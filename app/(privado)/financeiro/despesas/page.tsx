import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/db";
import { addMonths, formatDayMonth, lastDayOfMonth, monthName, monthOf, monthSchema } from "@/lib/dates";
import { ensureExpenses } from "@/lib/expense-series";
import { byCategory, expenseCategoryLabel, expenseTotals, frequencyLabel, isPaid, nextOccurrence } from "@/lib/expenses";
import { getExpenseSeries } from "@/lib/finance-data";
import { todayInSaoPaulo } from "@/lib/leads";
import { formatBRL } from "@/lib/proposal-calc";
import { MonthNav } from "../_components/month-nav";
import { EditExpenseButton, NewExpenseButton, type ExpenseItem } from "./_components/expense-form";

type DespesasProps = { searchParams: Promise<{ mes?: string; nova?: string }> };

export default function Despesas({ searchParams }: DespesasProps) {
    return (
        <Suspense fallback={<DespesasSkeleton />}>
            <Conteudo searchParams={searchParams} />
        </Suspense>
    );
}

const monthHref = (month: string, current: string) =>
    month === current ? "/financeiro/despesas" : `/financeiro/despesas?mes=${month}`;

async function Conteudo({ searchParams }: DespesasProps) {
    await connection();
    const params = await searchParams;
    const today = todayInSaoPaulo();
    const current = monthOf(today);
    const month = monthSchema.safeParse(params.mes).data ?? current;
    await ensureExpenses(today);

    const [rows, allSeries] = await Promise.all([
        db.query.expenses.findMany({
            where: { date: { gte: `${month}-01`, lte: lastDayOfMonth(month) } },
            orderBy: { date: "asc", createdAt: "asc" },
        }),
        getExpenseSeries(today),
    ]);
    const seriesById = new Map(allSeries.map((series) => [series.id, series]));
    const repeating = allSeries.filter((series) => nextOccurrence(series, series.expenses, today) !== null).length;
    const { total, paid, planned } = expenseTotals(rows, today);
    const categories = byCategory(rows);
    const newButton = { today, autoOpen: params.nova === "1", closeHref: monthHref(month, current) };

    const items = rows.map((row): ExpenseItem => {
        const series = row.seriesId ? seriesById.get(row.seriesId) : undefined;
        return {
            id: row.id,
            description: row.description,
            category: row.category,
            amount: row.amount,
            date: row.date,
            series: series
                ? {
                      label: frequencyLabel(series, today),
                      frequency: series.frequency,
                      amount: series.amount,
                      paidTotal: series.paidTotal,
                      hasNext: series.occurrences === null || row.occurrence! < series.occurrences,
                  }
                : null,
        };
    });

    return (
        // Folga embaixo no celular: o botão "Nova despesa" fica fixo no rodapé.
        <div className="mt-5 pb-20 sm:pb-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <MonthNav
                    month={month}
                    prevHref={month > "2020-01" ? monthHref(addMonths(month, -1), current) : null}
                    nextHref={month < "2100-12" ? monthHref(addMonths(month, 1), current) : null}
                />
                <div className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-10 sm:static">
                    <NewExpenseButton {...newButton} className="inline-flex w-full items-center justify-center rounded-full bg-gradient-to-b from-[#c9a56c] to-dourado px-5 py-3 text-sm font-medium text-grafite shadow-[0_4px_16px_-6px_rgb(212_179_122/0.5)] transition-opacity duration-150 hover:opacity-90 sm:w-auto sm:py-2" />
                </div>
            </div>

            {rows.length === 0 ? (
                <div className="mt-5 rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center">
                    <p>Nenhuma despesa em {monthName(month)}</p>
                    <p className="mt-1 text-sm text-admin-muted">Anote aqui o que o negócio paga neste mês.</p>
                </div>
            ) : (
                <>
                    <div className="mt-5 grid gap-3 lg:grid-cols-2 lg:gap-4">
                        <section aria-label="Total do mês" className="admin-card p-4 sm:p-5">
                            <h2 className="text-sm text-admin-muted">Despesas de {monthName(month)}</h2>
                            <p className="mt-1 font-display text-3xl font-semibold tabular-nums">{formatBRL(total)}</p>
                            <p className="mt-2 text-sm text-admin-muted tabular-nums">
                                <span className="text-admin-success">{formatBRL(paid)} pagas</span> · {formatBRL(planned)} previstas
                            </p>
                        </section>
                        <section aria-label="Por categoria" className="admin-card p-4 sm:p-5">
                            <h2 className="text-sm text-admin-muted">Por categoria</h2>
                            <ul className="mt-3 space-y-3">
                                {categories.map((group) => (
                                    <li key={group.category} className="text-sm">
                                        <p className="flex justify-between gap-3">
                                            <span>{expenseCategoryLabel[group.category]}</span>
                                            <span className="tabular-nums">{formatBRL(group.total)}</span>
                                        </p>
                                        <div aria-hidden="true" className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                                            <div
                                                className="h-full rounded-full bg-dourado"
                                                style={{ width: `${(group.total / categories[0].total) * 100}%` }}
                                            />
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    </div>

                    <section aria-label={`Despesas de ${monthName(month)}`} className="mt-6">
                        <div aria-hidden="true" className="hidden grid-cols-[4rem_1fr_12rem_8rem_6rem] gap-4 px-4 pb-2 text-xs text-admin-muted md:grid">
                            <span>Data</span>
                            <span>Descrição</span>
                            <span>Categoria</span>
                            <span className="text-right">Valor</span>
                            <span>Situação</span>
                        </div>
                        <ul className="admin-card divide-y divide-white/[0.05] overflow-hidden">
                            {items.map((item) => (
                                <li key={item.id}>
                                    <EditExpenseButton
                                        item={item}
                                        today={today}
                                        className="grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 px-4 py-3 text-left text-sm transition-colors duration-150 hover:bg-white/[0.04] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-dourado md:grid-cols-[4rem_1fr_12rem_8rem_6rem]"
                                    >
                                        <span className="hidden text-admin-muted tabular-nums md:block">{formatDayMonth(item.date)}</span>
                                        <span className="min-w-0 font-medium wrap-break-word">
                                            {item.description}
                                            {item.series && (
                                                <span className="text-dourado" title={item.series.label}>
                                                    {" "}
                                                    <span aria-hidden="true">↻</span>
                                                    <span className="sr-only">(repete)</span>
                                                </span>
                                            )}
                                        </span>
                                        <span className="hidden text-admin-muted md:block">{expenseCategoryLabel[item.category]}</span>
                                        <span className="text-right tabular-nums">{formatBRL(item.amount)}</span>
                                        <span className="text-xs text-admin-muted max-md:col-span-2">
                                            <span className="md:hidden">
                                                {formatDayMonth(item.date)} · {expenseCategoryLabel[item.category]} ·{" "}
                                            </span>
                                            {isPaid(item.date, today) ? (
                                                <span className="text-admin-success">
                                                    <span aria-hidden="true">● </span>Paga
                                                </span>
                                            ) : (
                                                <span>
                                                    <span aria-hidden="true">○ </span>Prevista
                                                </span>
                                            )}
                                        </span>
                                    </EditExpenseButton>
                                </li>
                            ))}
                        </ul>
                        <p className="mt-3 text-xs text-admin-muted">
                            Despesa com data de hoje ou passada conta como paga sozinha. Toque em uma para editar.
                        </p>
                    </section>
                </>
            )}

            {repeating > 0 && (
                <Link href="/financeiro/despesas/repetem" className="mt-5 inline-block text-sm text-dourado hover:underline">
                    ↻ Despesas que repetem · {repeating}
                </Link>
            )}
        </div>
    );
}

function DespesasSkeleton() {
    return (
        <div aria-hidden="true" className="mt-6 space-y-6">
            <div className="h-9 w-56 animate-pulse rounded-full bg-white/[0.04]" />
            <div className="h-32 animate-pulse rounded-2xl bg-white/[0.04]" />
            <div className="h-48 animate-pulse rounded-2xl bg-white/[0.04]" />
        </div>
    );
}
