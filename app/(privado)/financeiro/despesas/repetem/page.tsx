import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { ensureExpenses } from "@/lib/expense-series";
import { expenseCategoryLabel, frequencyLabel, nextOccurrence, shortDate } from "@/lib/expenses";
import { getExpenseSeries } from "@/lib/finance-data";
import { todayInSaoPaulo } from "@/lib/leads";
import { formatBRL } from "@/lib/proposal-calc";
import { smallSecondary } from "../../receber/_components/styles";
import { EditExpenseButton } from "../_components/expense-form";
import { StopSeriesButton } from "../_components/stop-series-button";

export default function DespesasQueRepetem() {
    return (
        <div className="mt-5">
            <Link href="/financeiro/despesas" className="text-sm text-admin-muted hover:text-admin-text">
                <span aria-hidden="true">←</span> Despesas
            </Link>
            <h2 className="mt-3 font-display text-xl font-medium">Despesas que repetem</h2>
            <Suspense fallback={<div aria-hidden="true" className="mt-4 h-48 animate-pulse rounded-2xl bg-white/[0.04]" />}>
                <Lista />
            </Suspense>
        </div>
    );
}

async function Lista() {
    await connection();
    const today = todayInSaoPaulo();
    await ensureExpenses(today);
    const active = (await getExpenseSeries(today)).flatMap((series) => {
        const next = nextOccurrence(series, series.expenses, today);
        return next ? [{ ...series, next }] : [];
    });

    if (active.length === 0) {
        return (
            <p className="mt-4 rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center text-sm text-admin-muted">
                Nenhuma despesa repetindo. Ao criar uma despesa, escolha &quot;Todo mês&quot; ou &quot;Todo ano&quot;.
            </p>
        );
    }

    const sumOf = (frequency: "monthly" | "yearly") =>
        active.reduce((sum, series) => sum + (series.frequency === frequency ? series.amount : 0), 0);
    const monthly = sumOf("monthly");
    const yearly = sumOf("yearly");

    return (
        <>
            <p className="mt-1 text-sm text-admin-muted tabular-nums">
                Somam{" "}
                {[monthly > 0 && `${formatBRL(monthly)} por mês`, yearly > 0 && `${formatBRL(yearly)} por ano`]
                    .filter(Boolean)
                    .join(" + ")}
                .
            </p>
            <ul className="admin-card mt-4 divide-y divide-white/[0.05] overflow-hidden">
                {active.map((series) => (
                    <li key={series.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 text-sm">
                        <div className="min-w-0 flex-1 basis-56">
                            <p className="font-medium wrap-break-word">{series.description}</p>
                            <p className="text-xs text-admin-muted">{expenseCategoryLabel[series.category]}</p>
                        </div>
                        <div className="min-w-0 flex-1 basis-48 text-xs text-admin-muted">
                            <p>{frequencyLabel(series, today)}</p>
                            <p>Próxima em {shortDate(series.next.date, today)}</p>
                        </div>
                        <span className="tabular-nums">{formatBRL(series.amount)}</span>
                        <span className="ml-auto flex gap-2">
                            <EditExpenseButton
                                fromSeries
                                today={today}
                                className={smallSecondary}
                                item={{
                                    id: series.id,
                                    description: series.description,
                                    category: series.category,
                                    amount: series.amount,
                                    date: series.next.date,
                                    series: {
                                        label: frequencyLabel(series, today),
                                        frequency: series.frequency,
                                        amount: series.amount,
                                        paidTotal: series.paidTotal,
                                        hasNext: true,
                                    },
                                }}
                            >
                                Editar
                            </EditExpenseButton>
                            <StopSeriesButton id={series.id} description={series.description} />
                        </span>
                    </li>
                ))}
            </ul>
            <p className="mt-3 text-xs text-admin-muted">
                Encerrar apaga as próximas ocorrências. As já pagas continuam no histórico.
            </p>
        </>
    );
}
