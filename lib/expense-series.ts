// Parte das despesas que fala com o banco: cria as ocorrências das que repetem e aplica mudanças em várias de uma vez.
// As regras de calendário ficam em lib/expenses.ts.
import { and, eq, gte, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { expenses, expenseSeries } from "@/db/schema";
import { missingOccurrences, occurrenceDate, type ExpenseCategory } from "@/lib/expenses";
import type { Tx } from "@/lib/plan-receivables";

export type SeriesRow = typeof expenseSeries.$inferSelect;

export async function lockSeries(tx: Tx, id: string) {
    const [series] = await tx.select().from(expenseSeries).where(eq(expenseSeries.id, id)).for("update");
    return series;
}

// Cria as ocorrências que faltam. Chamar com a série travada (ou recém-criada na mesma transação).
export async function generateExpenses(tx: Tx, series: SeriesRow, today: string) {
    const missing = missingOccurrences(series, today);
    if (missing.length === 0) return;
    await tx
        .insert(expenses)
        .values(
            missing.map((row) => ({
                ...row,
                seriesId: series.id,
                description: series.description,
                category: series.category,
                amount: series.amount,
            })),
        )
        .onConflictDoNothing({ target: [expenses.seriesId, expenses.occurrence] });
    await tx
        .update(expenseSeries)
        .set({ generated: missing[missing.length - 1].occurrence })
        .where(eq(expenseSeries.id, series.id));
}

// Mesmo combinado das mensalidades: sem tarefa agendada, quem completa os meses é a tela que mostra despesas.
// As com fim já nascem inteiras, então só as sem fim precisam de conferência.
export async function ensureExpenses(today: string) {
    const endless = await db.select().from(expenseSeries).where(isNull(expenseSeries.occurrences));
    for (const { id } of endless.filter((series) => missingOccurrences(series, today).length > 0)) {
        await db.transaction(async (tx) => {
            const series = await lockSeries(tx, id);
            if (series) await generateExpenses(tx, series, today);
        });
    }
}

// Muda da ocorrência `from` em diante ("Esta e as próximas") ou todas (`from` = 1). Uma data nova move a âncora do
// calendário e redistribui as datas desse trecho; com a data igual, nenhuma data é tocada.
export async function changeSeries(
    tx: Tx,
    series: SeriesRow,
    input: {
        from: number;
        // Ocorrência que está sendo editada e a data que ela tinha.
        occurrence: number;
        previousDate: string;
        values: { description: string; category: ExpenseCategory; amount: number; date: string };
    },
    today: string,
) {
    const { description, category, amount, date } = input.values;
    const dateChanged = date !== input.previousDate;
    const [updated] = await tx
        .update(expenseSeries)
        .set({
            description,
            category,
            amount,
            ...(dateChanged && { anchorDate: date, anchorOccurrence: input.occurrence }),
        })
        .where(eq(expenseSeries.id, series.id))
        .returning();

    const scope = and(eq(expenses.seriesId, series.id), gte(expenses.occurrence, input.from));
    await tx.update(expenses).set({ description, category, amount }).where(scope);
    if (dateChanged) {
        const rows = await tx.select({ id: expenses.id, occurrence: expenses.occurrence }).from(expenses).where(scope);
        for (const row of rows) {
            await tx
                .update(expenses)
                .set({ date: occurrenceDate(updated, row.occurrence!) })
                .where(eq(expenses.id, row.id));
        }
    }
    // Se as datas vieram para mais perto, podem faltar meses no fim.
    await generateExpenses(tx, updated, today);
}

// Apaga da ocorrência `from` em diante e encerra a repetição ali. Sem nenhuma linha sobrando, a regra some também.
export async function endSeries(tx: Tx, series: SeriesRow, from: number) {
    await tx.delete(expenses).where(and(eq(expenses.seriesId, series.id), gte(expenses.occurrence, from)));
    const [{ left }] = await tx
        .select({ left: sql<number>`count(*)::int` })
        .from(expenses)
        .where(eq(expenses.seriesId, series.id));
    if (left === 0) await tx.delete(expenseSeries).where(eq(expenseSeries.id, series.id));
    else await tx.update(expenseSeries).set({ occurrences: from - 1 }).where(eq(expenseSeries.id, series.id));
}
