"use server";

import { and, eq, gt, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/db";
import { clients, plans, proposals, receivables } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { monthOf, addMonths } from "@/lib/dates";
import { todayInSaoPaulo } from "@/lib/leads";
import { generateReceivables, insertPlan, movePlanLiveDate, planHasReceipts } from "@/lib/plan-receivables";
import { editOpenDue, planStatus, priceOn, withPrice } from "@/lib/plans";
import {
    cancelPlanSchema,
    createPlanSchema,
    planIdSchema,
    proposalIdSchema,
    proposalLiveSchema,
    updatePlanSchema,
} from "@/lib/schemas/plan";

// Regra de negócio que não passou: aborta a transação (rollback) e vira mensagem na tela.
class PlanError extends Error {}

type ActionResult = { ok: true } | { ok: false; fieldErrors: Record<string, string[] | undefined>; formError: string | null };

function invalid(error: z.ZodError): ActionResult {
    return { ok: false, fieldErrors: z.flattenError(error).fieldErrors, formError: null };
}

async function run(work: () => Promise<{ proposalId?: string | null; clientId: string }>): Promise<ActionResult> {
    let changed;
    try {
        changed = await work();
    } catch (error) {
        if (error instanceof PlanError) return { ok: false, fieldErrors: {}, formError: error.message };
        throw error;
    }
    revalidatePath("/financeiro", "layout");
    revalidatePath("/hoje");
    revalidatePath(`/clientes/${changed.clientId}`);
    if (changed.proposalId) {
        revalidatePath("/propostas");
        revalidatePath(`/propostas/${changed.proposalId}`);
    }
    return { ok: true };
}

// Marca o site no ar (ou corrige a data). Na 1ª vez, se a proposta tem plano mensal, o plano nasce junto.
export async function setProposalLive(input: unknown) {
    await requireUser();
    const result = proposalLiveSchema.safeParse(input);
    if (!result.success) return invalid(result.error);
    const { proposalId, liveAt } = result.data;
    const today = todayInSaoPaulo();

    return run(() =>
        db.transaction(async (tx) => {
            const [proposal] = await tx
                .select()
                .from(proposals)
                .where(and(eq(proposals.id, proposalId), eq(proposals.status, "approved"), isNull(proposals.deletedAt)))
                .for("update");
            if (!proposal) throw new PlanError("Só uma proposta aprovada pode ter site no ar.");

            await tx.update(proposals).set({ liveAt }).where(eq(proposals.id, proposalId));

            const [plan] = await tx.select().from(plans).where(eq(plans.proposalId, proposalId)).for("update");
            if (plan) {
                if (plan.liveAt !== liveAt) await movePlanLiveDate(tx, plan, liveAt, today);
            } else if (proposal.liveAt === null && proposal.hostingMonthly !== null) {
                await insertPlan(
                    tx,
                    { clientId: proposal.clientId, proposalId, liveAt, value: proposal.hostingMonthly },
                    today,
                );
            }
            return { proposalId, clientId: proposal.clientId };
        }),
    );
}

// Desfaz a marcação: o projeto volta para "em execução" e o plano some, desde que nada tenha sido recebido.
export async function unsetProposalLive(input: unknown) {
    await requireUser();
    const result = proposalIdSchema.safeParse(input);
    if (!result.success) return invalid(result.error);
    const { proposalId } = result.data;

    return run(() =>
        db.transaction(async (tx) => {
            const [proposal] = await tx
                .select()
                .from(proposals)
                .where(and(eq(proposals.id, proposalId), isNull(proposals.deletedAt)))
                .for("update");
            if (!proposal || proposal.liveAt === null) throw new PlanError("Este site não está marcado no ar.");

            const [plan] = await tx.select().from(plans).where(eq(plans.proposalId, proposalId)).for("update");
            if (plan) {
                if (await planHasReceipts(tx, plan.id)) {
                    throw new PlanError("Já existe mensalidade recebida deste plano. Corrija a data em vez de desmarcar.");
                }
                await tx.delete(receivables).where(eq(receivables.planId, plan.id));
                await tx.delete(plans).where(eq(plans.id, plan.id));
            }
            await tx.update(proposals).set({ liveAt: null }).where(eq(proposals.id, proposalId));
            return { proposalId, clientId: proposal.clientId };
        }),
    );
}

export async function createPlan(input: unknown) {
    await requireUser();
    const result = createPlanSchema.safeParse(input);
    if (!result.success) return invalid(result.error);
    const data = result.data;
    const today = todayInSaoPaulo();

    return run(() =>
        db.transaction(async (tx) => {
            if (data.origin === "client") {
                const [client] = await tx
                    .select({ id: clients.id })
                    .from(clients)
                    .where(and(eq(clients.id, data.clientId), isNull(clients.deletedAt)));
                if (!client) throw new PlanError("Cliente não encontrado.");
                await insertPlan(tx, { clientId: client.id, proposalId: null, liveAt: data.liveAt, value: data.value }, today);
                return { clientId: client.id };
            }

            const [proposal] = await tx
                .select()
                .from(proposals)
                .where(
                    and(eq(proposals.id, data.proposalId), eq(proposals.status, "approved"), isNull(proposals.deletedAt)),
                )
                .for("update");
            if (!proposal || proposal.liveAt === null) throw new PlanError("Marque o site no ar antes de criar o plano.");
            const [existing] = await tx.select({ id: plans.id }).from(plans).where(eq(plans.proposalId, proposal.id));
            if (existing) throw new PlanError("Esta proposta já tem plano.");
            await insertPlan(
                tx,
                { clientId: proposal.clientId, proposalId: proposal.id, liveAt: proposal.liveAt, value: data.value },
                today,
            );
            return { proposalId: proposal.id, clientId: proposal.clientId };
        }),
    );
}

// Reajuste e/ou troca do dia de vencimento. Mensalidade recebida nunca muda.
export async function updatePlan(input: unknown) {
    await requireUser();
    const result = updatePlanSchema.safeParse(input);
    if (!result.success) return invalid(result.error);
    const { planId, value, from, dueDay } = result.data;
    const today = todayInSaoPaulo();

    return run(() =>
        db.transaction(async (tx) => {
            const [plan] = await tx.select().from(plans).where(eq(plans.id, planId)).for("update");
            if (!plan) throw new PlanError("Plano não encontrado.");
            if (plan.cancelledAt !== null) throw new PlanError("Plano cancelado não pode ser editado.");

            const wasFree = priceOn(plan.prices, from) === 0;
            const prices = withPrice(plan.prices, { from, value });
            const change = { value, from, dueDay: dueDay === plan.dueDay ? null : dueDay };

            const open = await tx
                .select()
                .from(receivables)
                .where(and(eq(receivables.planId, planId), isNull(receivables.receivedDate)))
                .for("update");

            for (const row of open) {
                if (row.expectedDate === null) continue;
                const next = editOpenDue({ date: row.expectedDate, value: row.expectedAmount }, change, {
                    today,
                    billingStartsAt: plan.billingStartsAt,
                });
                // Plano que virou gratuito não tem cobrança de R$ 0,00: a mensalidade prevista sai.
                if (next.value === 0) await tx.delete(receivables).where(eq(receivables.id, row.id));
                else if (next.value !== row.expectedAmount || next.date !== row.expectedDate) {
                    await tx
                        .update(receivables)
                        .set({ expectedAmount: next.value, expectedDate: next.date })
                        .where(eq(receivables.id, row.id));
                }
            }

            const [updated] = await tx
                .update(plans)
                .set({
                    prices,
                    dueDay,
                    // Deixou de ser gratuito: os meses a partir de `from` não têm mensalidade e precisam ser criados.
                    ...(wasFree && value > 0 && { generatedThrough: addMonths(monthOf(from), -1) }),
                })
                .where(eq(plans.id, planId))
                .returning();
            await generateReceivables(tx, updated, today);
            return { proposalId: plan.proposalId, clientId: plan.clientId };
        }),
    );
}

// Cancelar apaga as mensalidades não recebidas que venceriam depois da data. As vencidas até ela continuam a receber.
export async function cancelPlan(input: unknown) {
    await requireUser();
    const result = cancelPlanSchema.safeParse(input);
    if (!result.success) return invalid(result.error);
    const { planId, cancelledAt, reason, note } = result.data;

    return run(() =>
        db.transaction(async (tx) => {
            const [plan] = await tx.select().from(plans).where(eq(plans.id, planId)).for("update");
            if (!plan) throw new PlanError("Plano não encontrado.");
            if (plan.cancelledAt !== null) throw new PlanError("Este plano já foi cancelado.");
            if (cancelledAt < plan.liveAt) throw new PlanError("A data é anterior ao dia em que o site foi ao ar.");

            await tx
                .update(plans)
                .set({ cancelledAt, cancelReason: reason, cancelNote: reason === "other" ? (note ?? null) : null })
                .where(eq(plans.id, planId));
            await tx
                .delete(receivables)
                .where(
                    and(
                        eq(receivables.planId, planId),
                        isNull(receivables.receivedDate),
                        gt(receivables.expectedDate, cancelledAt),
                    ),
                );
            return { proposalId: plan.proposalId, clientId: plan.clientId };
        }),
    );
}

async function setCourtesyNotice(input: unknown, notified: boolean) {
    await requireUser();
    const result = planIdSchema.safeParse(input);
    if (!result.success) return invalid(result.error);
    const today = todayInSaoPaulo();

    return run(async () => {
        const [plan] = await db.select().from(plans).where(eq(plans.id, result.data.planId));
        if (!plan || planStatus(plan, today) === "cancelled") throw new PlanError("Plano não encontrado ou cancelado.");
        await db
            .update(plans)
            .set({ courtesyNoticeAt: notified ? today : null })
            .where(eq(plans.id, plan.id));
        return { proposalId: plan.proposalId, clientId: plan.clientId };
    });
}

export async function markCourtesyNotified(input: unknown) {
    return setCourtesyNotice(input, true);
}

export async function undoCourtesyNotified(input: unknown) {
    return setCourtesyNotice(input, false);
}
