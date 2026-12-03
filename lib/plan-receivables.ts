// Parte do plano mensal que fala com o banco: cria as mensalidades previstas e mantém sempre os próximos meses
// prontos. As regras de data e valor ficam em lib/plans.ts.
import { and, eq, isNotNull, isNull, lt, or } from "drizzle-orm";
import { db } from "@/db";
import { plans, receivables } from "@/db/schema";
import { addMonths, monthOf } from "@/lib/dates";
import { MONTHS_AHEAD, planDates, plannedDues, type PlanPrice } from "@/lib/plans";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type PlanRow = typeof plans.$inferSelect;

// Cria as mensalidades que faltam até o fim do 3º mês seguinte e avança o marcador do plano.
export async function generateReceivables(tx: Tx, plan: PlanRow, today: string) {
    const horizon = addMonths(monthOf(today), MONTHS_AHEAD);
    const dues = plannedDues(plan, today, plan.generatedThrough);

    if (dues.length > 0) {
        await tx
            .insert(receivables)
            .values(
                dues.map((due) => ({
                    clientId: plan.clientId,
                    planId: plan.id,
                    planMonth: due.month,
                    description: "Mensalidade",
                    expectedAmount: due.value,
                    expectedDate: due.date,
                })),
            )
            .onConflictDoNothing({ target: [receivables.planId, receivables.planMonth] });
    }
    await tx.update(plans).set({ generatedThrough: horizon }).where(eq(plans.id, plan.id));
}

// Não há tarefa agendada no sistema: quem completa os meses é a própria tela que mostra mensalidades, antes de ler.
// Quando nada falta (quase sempre), custa uma consulta que volta vazia.
export async function ensurePlanReceivables(today: string) {
    const horizon = addMonths(monthOf(today), MONTHS_AHEAD);
    const behind = and(
        isNull(plans.cancelledAt),
        or(isNull(plans.generatedThrough), lt(plans.generatedThrough, horizon)),
    );
    const pending = await db.select({ id: plans.id }).from(plans).where(behind);

    for (const { id } of pending) {
        await db.transaction(async (tx) => {
            // Trava o plano e confere de novo: outra aba pode ter completado ou cancelado neste meio-tempo.
            const [plan] = await tx.select().from(plans).where(and(eq(plans.id, id), behind)).for("update");
            if (plan) await generateReceivables(tx, plan, today);
        });
    }
}

export async function insertPlan(
    tx: Tx,
    input: { clientId: string; proposalId: string | null; liveAt: string; value: number },
    today: string,
) {
    const { billingStartsAt, dueDay } = planDates(input.liveAt);
    const prices: PlanPrice[] = [{ from: billingStartsAt, value: input.value }];
    const [plan] = await tx
        .insert(plans)
        .values({
            clientId: input.clientId,
            proposalId: input.proposalId,
            liveAt: input.liveAt,
            billingStartsAt,
            dueDay,
            prices,
        })
        .returning();
    await generateReceivables(tx, plan, today);
    return plan;
}

// Recebimentos previstos do projeto que seguem a data "no ar": ao marcar, os sem data; ao corrigir, os que estavam
// na data antiga. `to` nulo (desmarcou) devolve estes para "sem data".
export async function moveProjectReceivables(tx: Tx, proposalId: string, from: string | null, to: string | null) {
    await tx
        .update(receivables)
        .set({ expectedDate: to })
        .where(
            and(
                eq(receivables.proposalId, proposalId),
                isNull(receivables.receivedDate),
                from === null ? isNull(receivables.expectedDate) : eq(receivables.expectedDate, from),
            ),
        );
}

export async function planHasReceipts(tx: Tx, planId: string) {
    const [row] = await tx
        .select({ id: receivables.id })
        .from(receivables)
        .where(and(eq(receivables.planId, planId), isNotNull(receivables.receivedDate)))
        .limit(1);
    return row !== undefined;
}

// Corrigiu a data "no ar". Sem mensalidade recebida, as datas do plano são refeitas; com alguma recebida (ou
// plano cancelado), só a data muda e as cobranças ficam como estão.
export async function movePlanLiveDate(tx: Tx, plan: PlanRow, liveAt: string, today: string) {
    if (plan.cancelledAt !== null || (await planHasReceipts(tx, plan.id))) {
        await tx.update(plans).set({ liveAt }).where(eq(plans.id, plan.id));
        return;
    }

    const { billingStartsAt, dueDay } = planDates(liveAt);
    await tx.delete(receivables).where(eq(receivables.planId, plan.id));
    const [updated] = await tx
        .update(plans)
        // O aviso de fim de cortesia citava a data antiga: volta a aparecer no Hoje com a certa.
        .set({ liveAt, billingStartsAt, dueDay, generatedThrough: null, courtesyNoticeAt: null })
        .where(eq(plans.id, plan.id))
        .returning();
    await generateReceivables(tx, updated, today);
}
