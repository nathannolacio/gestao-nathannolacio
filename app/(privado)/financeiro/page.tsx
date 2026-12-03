import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { db } from "@/db";
import { addMonths, capitalize, formatDayMonth, monthLabel, monthName, monthOf, monthSchema } from "@/lib/dates";
import { ensureExpenses } from "@/lib/expense-series";
import { getMoneyRows, getRecurring } from "@/lib/finance-data";
import { getGoalData } from "@/lib/goal-data";
import { todayInSaoPaulo } from "@/lib/leads";
import { ensurePlanReceivables } from "@/lib/plan-receivables";
import { formatBRL, totalFromRows } from "@/lib/proposal-calc";
import { validUntil } from "@/lib/proposal-validity";
import { daysAgo, firstMonth, forecast, openTotals, realized } from "@/lib/summary";
import { MonthNav } from "./_components/month-nav";
import { GoalProgress, longTermProgress } from "./metas/_components/goal-progress";

type ResumoProps = { searchParams: Promise<{ mes?: string }> };

export default function Resumo({ searchParams }: ResumoProps) {
    return (
        <Suspense fallback={<ResumoSkeleton />}>
            <Conteudo searchParams={searchParams} />
        </Suspense>
    );
}

const monthHref = (month: string, current: string) => (month === current ? "/financeiro" : `/financeiro?mes=${month}`);

async function Conteudo({ searchParams }: ResumoProps) {
    await connection();
    const params = await searchParams;
    const today = todayInSaoPaulo();
    const current = monthOf(today);
    await Promise.all([ensurePlanReceivables(today), ensureExpenses(today)]);

    const [data, recurring] = await Promise.all([getMoneyRows(), getRecurring(today)]);
    const first = firstMonth(data, today);
    const wanted = monthSchema.safeParse(params.mes).data ?? current;
    const month = wanted < first || wanted > current ? current : wanted;
    const isCurrent = month === current;
    const result = realized(month, data, today);
    const open = openTotals(data.open, today);
    const empty =
        result.received === 0 && result.spent === 0 && (!isCurrent || (open.thisMonth === 0 && open.overdue === 0));

    return (
        <div className="mt-5 space-y-8">
            {isCurrent && <MetaDoMes today={today} />}
            <section aria-label={`Resultado de ${monthLabel(month)}`}>
                <MonthNav
                    month={month}
                    prevHref={month > first ? monthHref(addMonths(month, -1), current) : null}
                    nextHref={isCurrent ? null : monthHref(addMonths(month, 1), current)}
                />
                <dl className="admin-card mt-4 divide-y divide-white/[0.05] sm:grid sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                    <Total label="Recebido">{formatBRL(result.received)}</Total>
                    <Total label="Despesas">{formatBRL(result.spent)}</Total>
                    <Total label="Sobrou no bolso" tone={result.left < 0 ? "bad" : result.left > 0 ? "good" : undefined}>
                        {signed(result.left)}
                    </Total>
                </dl>
                <div className="mt-3 space-y-1 text-sm text-admin-muted tabular-nums">
                    {empty && <p>Nada registrado em {monthName(month)}</p>}
                    {isCurrent && (
                        <p>
                            Ainda a receber neste mês: {formatBRL(open.thisMonth)} ·{" "}
                            <span className={open.overdue > 0 ? "text-rose-300" : undefined}>
                                Atrasado: {formatBRL(open.overdue)}
                            </span>
                        </p>
                    )}
                    <p>
                        {isCurrent && (
                            <>
                                Receita recorrente: {formatBRL(recurring.total)}/mês
                                {recurring.courtesy > 0 && ` (${formatBRL(recurring.courtesy)} em cortesia)`} ·{" "}
                            </>
                        )}
                        {result.planShare === null ? "–" : `${result.planShare}%`} do recebido no mês veio de mensalidades
                    </p>
                </div>
            </section>

            {isCurrent && (
                <>
                    <ProximosMeses rows={forecast(data, today)} current={current} />
                    <EmNegociacao today={today} />
                    {open.undated > 0 && (
                        <section aria-label="Sem data" className="admin-card flex flex-wrap items-center justify-between gap-3 p-4 text-sm sm:px-5">
                            <p>
                                <span className="font-medium tabular-nums">{formatBRL(open.undated)}</span>{" "}
                                <span className="text-admin-muted">a receber sem data (saldos na entrega)</span>
                            </p>
                            <Link href="/financeiro/receber#sem-data" className="text-dourado hover:underline">
                                Ver em A receber →
                            </Link>
                        </section>
                    )}
                </>
            )}
        </div>
    );
}

// Cartão da meta. A lógica e as edições estão em /financeiro/metas.
async function MetaDoMes({ today }: { today: string }) {
    const data = await getGoalData(today);
    return (
        <section aria-labelledby="meta-do-mes" className="admin-card admin-card-featured p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
                <h2 id="meta-do-mes" className="font-medium">
                    Meta de {monthName(data.current)}
                </h2>
                <Link href="/financeiro/metas" className="text-sm text-dourado hover:underline">
                    Ver metas →
                </Link>
            </div>
            <GoalProgress data={data} />
            <p className="mt-2 text-sm text-admin-muted tabular-nums">
                Rumo aos {formatBRL(data.settings.longTermGoal)}: {longTermProgress(data)}
            </p>
        </section>
    );
}

// "− R$ 85,10": com o sinal de menos de verdade, que alinha com os números.
function signed(cents: number) {
    return cents < 0 ? `− ${formatBRL(-cents)}` : formatBRL(cents);
}

function Total({ label, tone, children }: { label: string; tone?: "good" | "bad"; children: ReactNode }) {
    return (
        <div className="flex items-baseline justify-between gap-4 p-4 sm:block sm:p-5">
            <dt className="text-sm text-admin-muted">{label}</dt>
            <dd
                className={`font-display text-2xl font-semibold tabular-nums sm:mt-1 sm:text-3xl ${
                    tone === "good" ? "text-admin-success" : tone === "bad" ? "text-rose-300" : ""
                }`}
            >
                {children}
            </dd>
        </div>
    );
}

const columns = "md:grid-cols-[1.4fr_1fr_1fr_1fr_1fr]";

function ProximosMeses({ rows, current }: { rows: ReturnType<typeof forecast>; current: string }) {
    const negative = rows.filter((row) => row.left < 0);
    return (
        <section aria-labelledby="proximos-meses">
            <h2 id="proximos-meses" className="mb-3 font-medium">
                Próximos 3 meses
            </h2>
            <div className="admin-card overflow-hidden">
                <div aria-hidden="true" className={`hidden gap-4 px-5 pt-3 pb-1 text-xs text-admin-muted md:grid ${columns}`}>
                    <span>Mês</span>
                    <span className="text-right">Entra</span>
                    <span className="text-right">Sai</span>
                    <span className="text-right">Sobra</span>
                    <span className="text-right">Acumulado</span>
                </div>
                <ul className="divide-y divide-white/[0.05]">
                    {rows.map((row) => (
                        <li key={row.month}>
                            <Link
                                href={`/financeiro/receber?mes=${row.month}`}
                                title={`Ver o que entra em ${monthLabel(row.month)}`}
                                className={`grid grid-cols-3 gap-x-4 gap-y-1 px-4 py-3 text-sm tabular-nums transition-colors duration-150 hover:bg-white/[0.04] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-dourado sm:px-5 md:items-center ${columns}`}
                            >
                                <span className="col-span-3 font-medium md:col-span-1">
                                    {capitalize(monthName(row.month))}
                                    {row.month === current && <span className="font-normal text-admin-muted"> · atual</span>}
                                </span>
                                <Cell label="Entra">{formatBRL(row.comesIn)}</Cell>
                                <Cell label="Sai">{formatBRL(row.goesOut)}</Cell>
                                <Cell label="Sobra" bad={row.left < 0}>
                                    {signed(row.left)}
                                </Cell>
                                <span
                                    className={`col-span-3 text-xs md:col-span-1 md:text-right md:text-sm ${row.accumulated < 0 ? "text-rose-300" : "text-admin-muted"}`}
                                >
                                    <span className="md:sr-only">Acumulado </span>
                                    {signed(row.accumulated)}
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            </div>
            {negative.map((row) => (
                <p key={row.month} className="mt-3 text-sm text-rose-300">
                    {capitalize(monthName(row.month))} fecha negativo em {formatBRL(-row.left)}: as despesas passam do que está
                    previsto entrar.
                </p>
            ))}
        </section>
    );
}

function Cell({ label, bad, children }: { label: string; bad?: boolean; children: ReactNode }) {
    return (
        <span className={`md:text-right ${bad ? "text-rose-300" : ""}`}>
            <span className="block text-xs text-admin-muted md:sr-only">{label} </span>
            {children}
        </span>
    );
}

async function EmNegociacao({ today }: { today: string }) {
    const rows = await db.query.proposals.findMany({
        where: { status: "sent", deletedAt: { isNull: true } },
        with: { client: { columns: { name: true } }, items: true },
        orderBy: { sentAt: "desc" },
    });
    const proposals = rows.map((row) => ({ ...row, total: totalFromRows(row) }));
    const total = proposals.reduce((sum, row) => sum + row.total, 0);

    return (
        <section aria-labelledby="em-negociacao">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 id="em-negociacao" className="font-medium">
                    Em negociação
                </h2>
                {proposals.length > 0 && (
                    <p className="text-sm text-admin-muted tabular-nums">
                        {proposals.length === 1 ? "1 proposta enviada" : `${proposals.length} propostas enviadas`} · {formatBRL(total)}{" "}
                        {proposals.length === 1 ? "se fechar" : "se todas fecharem"}
                    </p>
                )}
            </div>
            {proposals.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-white/10 px-6 py-8 text-center text-sm text-admin-muted">
                    Nenhuma proposta esperando resposta
                </p>
            ) : (
                <>
                    <ul className="admin-card divide-y divide-white/[0.05] overflow-hidden">
                        {proposals.map((row) => (
                            <li key={row.id}>
                                <Link
                                    href={`/propostas/${row.id}`}
                                    className="flex items-center justify-between gap-4 px-4 py-3 text-sm transition-colors duration-150 hover:bg-white/[0.04] sm:px-5"
                                >
                                    <span className="min-w-0">
                                        <span className="block font-medium wrap-break-word">{row.client?.name ?? row.title}</span>
                                        {row.sentAt && <SentInfo sentAt={row.sentAt} today={today} />}
                                    </span>
                                    <span className="tabular-nums">{formatBRL(row.total)}</span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                    <p className="mt-3 text-xs text-admin-muted">Não entra na tabela acima.</p>
                </>
            )}
        </section>
    );
}

function SentInfo({ sentAt, today }: { sentAt: Date; today: string }) {
    const until = validUntil(sentAt);
    const limit = until && todayInSaoPaulo(until);
    return (
        <span className="block text-xs text-admin-muted">
            enviada {daysAgo(todayInSaoPaulo(sentAt), today)}
            {limit &&
                (limit < today ? (
                    <span className="text-rose-300"> · vencida {daysAgo(limit, today)}</span>
                ) : (
                    ` · vence ${limit === today ? "hoje" : formatDayMonth(limit)}`
                ))}
        </span>
    );
}

function ResumoSkeleton() {
    return (
        <div aria-hidden="true" className="mt-6 space-y-6">
            <div className="h-9 w-56 animate-pulse rounded-full bg-white/[0.04]" />
            <div className="h-28 animate-pulse rounded-2xl bg-white/[0.04]" />
            <div className="h-56 animate-pulse rounded-2xl bg-white/[0.04]" />
        </div>
    );
}
