"use server";

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { expenses, expenseSeries } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { changeSeries, endSeries, generateExpenses, lockSeries } from "@/lib/expense-series";
import { nextOccurrence } from "@/lib/expenses";
import { FinanceError, invalid, runFinance } from "@/lib/finance-action";
import { todayInSaoPaulo } from "@/lib/leads";
import type { Tx } from "@/lib/plan-receivables";
import {
    createExpenseSchema,
    deleteExpenseSchema,
    seriesIdSchema,
    updateExpenseSchema,
    updateSeriesSchema,
} from "@/lib/schemas/expense";

const GONE = "Esta despesa não existe mais. Atualize a tela.";

// Trava na ordem regra → linha em toda action, para duas abas não se travarem uma à outra.
async function lockExpense(tx: Tx, id: string) {
    const [peek] = await tx.select({ seriesId: expenses.seriesId }).from(expenses).where(eq(expenses.id, id));
    if (!peek) throw new FinanceError(GONE);
    const series = peek.seriesId ? await lockSeries(tx, peek.seriesId) : undefined;
    const [row] = await tx.select().from(expenses).where(eq(expenses.id, id)).for("update");
    if (!row || row.seriesId !== peek.seriesId || (row.seriesId && !series)) throw new FinanceError(GONE);
    return { row, series };
}

export async function createExpense(input: unknown) {
    await requireUser();
    const result = createExpenseSchema.safeParse(input);
    if (!result.success) return invalid(result.error);
    const { repeat, ...values } = result.data;

    return runFinance(() =>
        db.transaction(async (tx) => {
            if (!repeat) {
                await tx.insert(expenses).values(values);
                return;
            }
            const { date, ...rest } = values;
            const [series] = await tx
                .insert(expenseSeries)
                .values({ ...rest, ...repeat, anchorDate: date })
                .returning();
            await generateExpenses(tx, series, todayInSaoPaulo());
        }),
    );
}

export async function updateExpense(input: unknown) {
    await requireUser();
    const result = updateExpenseSchema.safeParse(input);
    if (!result.success) return invalid(result.error);
    const { id, scope, repeat, ...values } = result.data;
    const today = todayInSaoPaulo();

    return runFinance(() =>
        db.transaction(async (tx) => {
            const { row, series } = await lockExpense(tx, id);

            if (!series) {
                if (!repeat) {
                    await tx.update(expenses).set(values).where(eq(expenses.id, id));
                    return;
                }
                // Passou a repetir: esta despesa vira a 1ª da regra nova.
                const { date, ...rest } = values;
                const [created] = await tx
                    .insert(expenseSeries)
                    .values({ ...rest, ...repeat, anchorDate: date, generated: 1 })
                    .returning();
                await tx.update(expenses).set({ ...values, seriesId: created.id, occurrence: 1 }).where(eq(expenses.id, id));
                await generateExpenses(tx, created, today);
                return;
            }

            if (!scope) throw new FinanceError("Escolha em quais despesas aplicar a mudança.");
            if (scope === "one") {
                await tx.update(expenses).set(values).where(eq(expenses.id, id));
                return;
            }
            const occurrence = row.occurrence!;
            await changeSeries(
                tx,
                series,
                { from: scope === "all" ? 1 : occurrence, occurrence, previousDate: row.date, values },
                today,
            );
        }),
    );
}

export async function deleteExpense(input: unknown) {
    await requireUser();
    const result = deleteExpenseSchema.safeParse(input);
    if (!result.success) return invalid(result.error);
    const { id, scope } = result.data;

    return runFinance(() =>
        db.transaction(async (tx) => {
            const { row, series } = await lockExpense(tx, id);
            if (series && !scope) throw new FinanceError("Escolha quais despesas apagar.");
            if (!series || scope === "one") {
                await tx.delete(expenses).where(eq(expenses.id, id));
                return;
            }
            await endSeries(tx, series, scope === "all" ? 1 : row.occurrence!);
        }),
    );
}

// Próxima ocorrência não paga, calculada no servidor com a regra travada.
async function lockNext(tx: Tx, id: string, today: string) {
    const series = await lockSeries(tx, id);
    if (!series) throw new FinanceError(GONE);
    const rows = await tx
        .select({ occurrence: expenses.occurrence, date: expenses.date })
        .from(expenses)
        .where(eq(expenses.seriesId, id));
    const next = nextOccurrence(series, rows, today);
    if (!next) throw new FinanceError("Esta despesa já terminou de repetir. Atualize a tela.");
    return { series, next };
}

// Editar pela página "Despesas que repetem": vale da próxima em diante, ou em todas.
export async function updateSeries(input: unknown) {
    await requireUser();
    const result = updateSeriesSchema.safeParse(input);
    if (!result.success) return invalid(result.error);
    const { id, scope, ...values } = result.data;
    const today = todayInSaoPaulo();

    return runFinance(() =>
        db.transaction(async (tx) => {
            const { series, next } = await lockNext(tx, id, today);
            await changeSeries(
                tx,
                series,
                {
                    from: scope === "all" ? 1 : next.occurrence,
                    occurrence: next.occurrence,
                    previousDate: next.date,
                    values,
                },
                today,
            );
        }),
    );
}

// Encerrar: apaga da próxima em diante. As já pagas continuam no histórico.
export async function stopSeries(input: unknown) {
    await requireUser();
    const result = seriesIdSchema.safeParse(input);
    if (!result.success) return invalid(result.error);

    return runFinance(() =>
        db.transaction(async (tx) => {
            const { series, next } = await lockNext(tx, result.data.id, todayInSaoPaulo());
            await endSeries(tx, series, next.occurrence);
        }),
    );
}
