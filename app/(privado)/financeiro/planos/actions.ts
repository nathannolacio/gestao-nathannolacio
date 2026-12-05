"use server";

import { and, eq, gt, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/db";
import { clients, plans, proposals, receivables } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { addMonths, monthOf } from "@/lib/dates";
import { FinanceError, invalid, runFinance } from "@/lib/finance-action";
import { todayInSaoPaulo } from "@/lib/leads";
import {
    generateReceivables,
    insertPlan,
    movePlanLiveDate,
    moveProjectReceivables,
    planHasReceipts,
} from "@/lib/plan-receivables";
import { editOpenDue, planStatus, priceOn, withPrice } from "@/lib/plans";
import {
    cancelPlanSchema,
    createPlanSchema,
    planIdSchema,
    proposalHoursSchema,
    proposalIdSchema,
    proposalLiveSchema,
    updatePlanSchema,
} from "@/lib/schemas/plan";

// Marca o site no ar (ou corrige a data). Na 1ª vez, se a proposta tem plano mensal, o plano nasce junto.
export async function setProposalLive(input: unknown) {
    await requireUser();
    const result = proposalLiveSchema.safeParse(input);
    if (!result.success) return invalid(result.error);
    const { proposalId, liveAt, hours } = result.data;
    const today = todayInSaoPaulo();

    return runFinance(() =>
        db.transaction(async (tx) => {
            const [proposal] = await tx
                .select()
                .from(proposals)
                .where(and(eq(proposals.id, proposalId), eq(proposals.status, "approved"), isNull(proposals.deletedAt)))
                .for("update");
            if (!proposal) throw new FinanceError("Só uma proposta aprovada pode ter site no ar.");

            await tx
                .update(proposals)
                .set({ liveAt, ...(hours !== undefined && { workedMinutes: hours }) })
                .where(eq(proposals.id, proposalId));
            // O saldo "na entrega" (recebimento do projeto sem data) ganha a data em que o site foi ao ar. Se a data
            // for corrigida depois, o que veio dela acompanha.
            await moveProjectReceivables(tx, proposalId, proposal.liveAt, liveAt);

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

// Horas gastas no projeto, informadas (ou apagadas) depois.
export async function setProposalHours(input: unknown) {
    await requireUser();
    const result = proposalHoursSchema.safeParse(input);
    if (!result.success) return invalid(result.error);
    const { proposalId, hours } = result.data;

    return runFinance(async () => {
        const [row] = await db
            .update(proposals)
            .set({ workedMinutes: hours })
            .where(and(eq(proposals.id, proposalId), eq(proposals.status, "approved"), isNull(proposals.deletedAt)))
            .returning({ id: proposals.id });
        if (!row) throw new FinanceError("Só uma proposta aprovada tem horas de projeto.");
        return { proposalId };
    });
}

// Desfaz a marcação: o projeto volta para "em execução" e o plano some, desde que nada tenha sido recebido.
export async function unsetProposalLive(input: unknown) {
    await requireUser();
    const result = proposalIdSchema.safeParse(input);
    if (!result.success) return invalid(result.error);
    const { proposalId } = result.data;

    return runFinance(() =>
        db.transaction(async (tx) => {
            const [proposal] = await tx
                .select()
                .from(proposals)
                .where(and(eq(proposals.id, proposalId), isNull(proposals.deletedAt)))
                .for("update");
            if (!proposal || proposal.liveAt === null) throw new FinanceError("Este site não está marcado no ar.");

            const [plan] = await tx.select().from(plans).where(eq(plans.proposalId, proposalId)).for("update");
            if (plan) {
                if (await planHasReceipts(tx, plan.id)) {
                    throw new FinanceError("Já existe mensalidade recebida deste plano. Corrija a data em vez de desmarcar.");
                }
                await tx.delete(receivables).where(eq(receivables.planId, plan.id));
                await tx.delete(plans).where(eq(plans.id, plan.id));
            }
            await tx.update(proposals).set({ liveAt: null }).where(eq(proposals.id, proposalId));
            await moveProjectReceivables(tx, proposalId, proposal.liveAt, null);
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

    return runFinance(() =>
        db.transaction(async (tx) => {
            if (data.origin === "client") {
                const [client] = await tx
                    .select({ id: clients.id })
                    .from(clients)
                    .where(and(eq(clients.id, data.clientId), isNull(clients.deletedAt)));
                if (!client) throw new FinanceError("Cliente não encontrado.");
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
            if (!proposal || proposal.liveAt === null) throw new FinanceError("Marque o site no ar antes de criar o plano.");
            const [existing] = await tx.select({ id: plans.id }).from(plans).where(eq(plans.proposalId, proposal.id));
            if (existing) throw new FinanceError("Esta proposta já tem plano.");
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

    return runFinance(() =>
        db.transaction(async (tx) => {
            const [plan] = await tx.select().from(plans).where(eq(plans.id, planId)).for("update");
            if (!plan) throw new FinanceError("Plano não encontrado.");
            if (plan.cancelledAt !== null) throw new FinanceError("Plano cancelado não pode ser editado.");

            const wasFree = priceOn(plan.prices, from) === 0;
            const prices = withPrice(plan.prices, { from, value });
            const change = { value, from, dueDay: dueDay === plan.dueDay ? null : dueDay };

            const open = await tx
                .select()
                .from(receivables)
                .where(
                    and(
                        eq(receivables.planId, planId),
                        // Só mensalidade: um "(restante)" é dívida antiga e não muda de valor.
                        isNotNull(receivables.planMonth),
                        isNull(receivables.receivedDate),
                    ),
                )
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

    return runFinance(() =>
        db.transaction(async (tx) => {
            const [plan] = await tx.select().from(plans).where(eq(plans.id, planId)).for("update");
            if (!plan) throw new FinanceError("Plano não encontrado.");
            if (plan.cancelledAt !== null) throw new FinanceError("Este plano já foi cancelado.");
            if (cancelledAt < plan.liveAt) throw new FinanceError("A data é anterior ao dia em que o site foi ao ar.");

            await tx
                .update(plans)
                .set({ cancelledAt, cancelReason: reason, cancelNote: reason === "other" ? (note ?? null) : null })
                .where(eq(plans.id, planId));
            await tx
                .delete(receivables)
                .where(
                    and(
                        eq(receivables.planId, planId),
                        isNotNull(receivables.planMonth),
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

    return runFinance(async () => {
        const [plan] = await db.select().from(plans).where(eq(plans.id, result.data.planId));
        if (!plan || planStatus(plan, today) === "cancelled") throw new FinanceError("Plano não encontrado ou cancelado.");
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
