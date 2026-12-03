// Leituras das Metas, usadas pelo Resumo e pela aba Metas.
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { financeSettings, monthlyGoals } from "@/db/schema";
import { addMonths, lastDayOfMonth, monthOf } from "@/lib/dates";
import { getMoneyRows, getRecurring } from "@/lib/finance-data";
import { capacityOf, defaultSettings, suggestGoal, type MonthResult } from "@/lib/goals";
import { daysBetween, todayInSaoPaulo } from "@/lib/leads";
import { totalFromRows } from "@/lib/proposal-calc";
import { agreedTotal } from "@/lib/receivables";
import { averageReceived, firstMonth } from "@/lib/summary";

async function getSettings() {
    const [row] = await db.select().from(financeSettings).where(eq(financeSettings.id, 1));
    return row ?? defaultSettings;
}

// A meta do mês nasce no primeiro acesso, com a sugestão daquele momento. Depois só muda se for editada.
async function ensureGoal(month: string, suggestion: { projects: number; value: number | null }) {
    const read = () => db.select().from(monthlyGoals).where(eq(monthlyGoals.month, month));
    const [existing] = await read();
    if (existing) return existing;
    await db
        .insert(monthlyGoals)
        .values({ month, projects: suggestion.projects, value: suggestion.value })
        .onConflictDoNothing();
    // Lê de novo: outra aba pode ter criado (e até editado) neste meio-tempo.
    const [created] = await read();
    return created;
}

export async function getGoalData(today: string) {
    const current = monthOf(today);
    const previousMonth = addMonths(current, -1);

    const [settings, recurring, money, approved] = await Promise.all([
        getSettings(),
        getRecurring(today),
        getMoneyRows(),
        db.query.proposals.findMany({
            where: { status: "approved", deletedAt: { isNull: true }, approvedAt: { isNotNull: true } },
            with: { items: true, client: { columns: { name: true } } },
            orderBy: { liveAt: "asc" },
        }),
    ]);

    // Projetos fechados e valor combinado (Pix já com desconto) por mês da aprovação, no fuso de São Paulo.
    const results = new Map<string, MonthResult>();
    for (const proposal of approved) {
        const month = monthOf(todayInSaoPaulo(proposal.approvedAt!));
        const result = results.get(month) ?? { projects: 0, value: 0 };
        result.projects += 1;
        result.value += agreedTotal(totalFromRows(proposal), proposal.paymentMethod);
        results.set(month, result);
    }
    const resultOf = (month: string): MonthResult => results.get(month) ?? { projects: 0, value: 0 };

    const measured = approved.flatMap((proposal) =>
        proposal.workedMinutes !== null && proposal.liveAt !== null
            ? [
                  {
                      id: proposal.id,
                      name: proposal.client?.name ?? proposal.title,
                      liveAt: proposal.liveAt,
                      minutes: proposal.workedMinutes,
                  },
              ]
            : [],
    );
    const capacity = capacityOf(settings, recurring.plans, measured.map((project) => project.minutes));
    const previous = resultOf(previousMonth);
    const suggestion = suggestGoal(previous, capacity.projects);
    const goal = await ensureGoal(current, suggestion);
    const goals = await db.select().from(monthlyGoals);

    // Histórico: do primeiro mês com meta ou projeto fechado até o atual, do mais novo para o mais antigo.
    const oldest = [current, ...goals.map((row) => row.month), ...results.keys()].sort()[0];
    const history = [];
    for (let month = current; month >= oldest; month = addMonths(month, -1)) {
        history.push({ month, goal: goals.find((row) => row.month === month) ?? null, result: resultOf(month) });
    }

    return {
        current,
        previousMonth,
        previous,
        settings,
        recurring,
        measured,
        capacity,
        suggestion,
        goal,
        result: resultOf(current),
        daysLeft: daysBetween(today, lastDayOfMonth(current)) + 1,
        average: averageReceived(money.received, firstMonth(money, today), today),
        history,
    };
}

export type GoalData = Awaited<ReturnType<typeof getGoalData>>;
