import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import * as z from "zod";
import { db } from "@/db";
import { capitalize, formatDayMonth, monthLabel, monthName, monthOf, pluralDays } from "@/lib/dates";
import { chargeMessage, getOpenReceivables, receivableHref, type OpenReceivableRow } from "@/lib/finance-data";
import { daysBetween, todayInSaoPaulo } from "@/lib/leads";
import { ensurePlanReceivables } from "@/lib/plan-receivables";
import { formatBRL } from "@/lib/proposal-calc";
import { receiptMethodLabel, situationLabel, situationOf } from "@/lib/receivables";
import { ChargeLink } from "./_components/charge-link";
import { ReceiveButton, UndoReceiveButton } from "./_components/receive-button";
import { EditReceivableButton, NewReceivableButton } from "./_components/receivable-form";

type ReceberProps = { searchParams: Promise<{ ver?: string; mes?: string; cliente?: string }> };

export default function Receber({ searchParams }: ReceberProps) {
    return (
        <Suspense fallback={<ReceberSkeleton />}>
            <Conteudo searchParams={searchParams} />
        </Suspense>
    );
}

const monthSchema = z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/);

async function Conteudo({ searchParams }: ReceberProps) {
    await connection();
    const params = await searchParams;
    const view = params.ver === "recebidos" ? "recebidos" : "receber";
    const month = monthSchema.safeParse(params.mes).data ?? null;
    const clientId = z.uuid().safeParse(params.cliente).data ?? null;
    const today = todayInSaoPaulo();
    await ensurePlanReceivables(today);

    const clients = await db.query.clients.findMany({
        where: { deletedAt: { isNull: true } },
        columns: { id: true, name: true },
        orderBy: { name: "asc" },
    });
    const clientName = clients.find((client) => client.id === clientId)?.name ?? null;
    // Filtros que vêm de outras telas (mês do Resumo, cliente da ficha) e passam de uma visão para a outra.
    const query = (next: { ver?: string; mes?: string | null; cliente?: string | null }) => {
        const search = new URLSearchParams();
        if (next.ver) search.set("ver", next.ver);
        if (next.mes) search.set("mes", next.mes);
        if (next.cliente) search.set("cliente", next.cliente);
        const text = search.toString();
        return `/financeiro/receber${text && `?${text}`}`;
    };

    return (
        <div className="mt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div role="group" aria-label="Mostrar" className="inline-flex rounded-xl border border-white/[0.08] p-1 text-sm">
                    {(["receber", "recebidos"] as const).map((key) => (
                        <Link
                            key={key}
                            href={query({ ver: key === "recebidos" ? key : undefined, mes: month, cliente: clientId })}
                            aria-current={key === view ? "true" : undefined}
                            className={`rounded-lg px-3 py-1.5 transition-colors duration-150 ${
                                key === view ? "bg-white/[0.08] text-admin-text" : "text-admin-muted hover:text-admin-text"
                            }`}
                        >
                            {key === "receber" ? "A receber" : "Recebidos"}
                        </Link>
                    ))}
                </div>
                {view === "receber" && <NewReceivableButton clients={clients} />}
            </div>

            {(month || clientName) && (
                <p className="mt-4 text-sm text-admin-muted">
                    Mostrando só {[clientName, month && monthLabel(month)].filter(Boolean).join(" · ")}.{" "}
                    <Link href={query({ ver: view === "recebidos" ? view : undefined })} className="text-dourado hover:underline">
                        Ver tudo
                    </Link>
                </p>
            )}

            {view === "receber" ? (
                <Abertos today={today} month={month} clientId={clientId} />
            ) : (
                <Recebidos month={month} clientId={clientId} />
            )}
        </div>
    );
}

type Filter = { month: string | null; clientId: string | null };

const sum = (rows: OpenReceivableRow[]) => rows.reduce((total, row) => total + row.expectedAmount, 0);

async function Abertos({ today, month, clientId }: Filter & { today: string }) {
    const thisMonth = monthOf(today);
    const rows = (await getOpenReceivables()).filter(
        (row) =>
            (!clientId || row.clientId === clientId) &&
            // Atrasado entra no mês atual, como na tabela do Resumo.
            (!month ||
                (row.expectedDate !== null &&
                    (monthOf(row.expectedDate) === month || (month === thisMonth && row.expectedDate < today)))),
    );

    if (rows.length === 0) {
        return (
            <Empty title="Nada a receber">
                Planeje os recebimentos na ficha de uma proposta aprovada, ou crie um avulso aqui.
            </Empty>
        );
    }

    const overdue = rows.filter((row) => situationOf(row, today) === "overdue");
    const dated = rows.filter((row) => situationOf(row, today) === "expected");
    const current = dated.filter((row) => monthOf(row.expectedDate!) === thisMonth);
    const later = dated.filter((row) => monthOf(row.expectedDate!) !== thisMonth);
    const undated = rows.filter((row) => row.expectedDate === null);
    const laterMonths = [...new Set(later.map((row) => monthOf(row.expectedDate!)))];

    return (
        <>
            <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:gap-4">
                <Tile label="Total a receber" className="col-span-2 sm:col-span-1">
                    {formatBRL(sum(rows))}
                </Tile>
                <Tile label="Atrasado" alert={overdue.length > 0}>
                    {formatBRL(sum(overdue))}
                </Tile>
                <Tile label="Este mês">{formatBRL(sum(current))}</Tile>
            </dl>

            <div className="mt-8 space-y-8">
                {overdue.length > 0 && (
                    <Group title="Atrasados" total={sum(overdue)} alert>
                        {overdue.map((row) => (
                            <OpenRow key={row.id} row={row} today={today} />
                        ))}
                    </Group>
                )}
                {current.length > 0 && (
                    <Group title={`Este mês · ${monthName(thisMonth)}`} total={sum(current)}>
                        {current.map((row) => (
                            <OpenRow key={row.id} row={row} today={today} />
                        ))}
                    </Group>
                )}
                {laterMonths.length > 0 && (
                    <section aria-label="Próximos meses">
                        <GroupTitle title="Próximos meses" total={sum(later)} />
                        <div className="admin-card divide-y divide-white/[0.05] overflow-hidden">
                            {laterMonths.map((key) => {
                                const inMonth = later.filter((row) => monthOf(row.expectedDate!) === key);
                                return (
                                    <div key={key}>
                                        <h3 className="flex justify-between gap-3 px-4 pt-3 text-sm text-admin-muted">
                                            <span>
                                                {key.slice(0, 4) === thisMonth.slice(0, 4)
                                                    ? capitalize(monthName(key))
                                                    : capitalize(monthLabel(key))}
                                            </span>
                                            <span className="tabular-nums">{formatBRL(sum(inMonth))}</span>
                                        </h3>
                                        <ul>
                                            {inMonth.map((row) => (
                                                <OpenRow key={row.id} row={row} today={today} />
                                            ))}
                                        </ul>
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                )}
                {undated.length > 0 && (
                    <section id="sem-data" aria-label="Sem data" className="scroll-mt-20">
                        <GroupTitle title="Sem data" hint="dependem da entrega" total={sum(undated)} />
                        <ul className="divide-y divide-white/[0.05] rounded-2xl border border-dashed border-white/15">
                            {undated.map((row) => (
                                <OpenRow key={row.id} row={row} today={today} />
                            ))}
                        </ul>
                    </section>
                )}
            </div>
        </>
    );
}

function OpenRow({ row, today }: { row: OpenReceivableRow; today: string }) {
    const overdue = situationOf(row, today) === "overdue";
    const item = { id: row.id, description: row.description, amount: row.expectedAmount, date: row.expectedDate };
    const subtitle = `${row.client.name} · ${row.description}${row.expectedDate ? ` de ${formatDayMonth(row.expectedDate)}` : ""}`;
    return (
        <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
            <Link href={receivableHref(row)} className="min-w-0 flex-1 basis-48 hover:text-dourado">
                <span className="block text-sm font-medium wrap-break-word">{row.client.name}</span>
                <span className="block text-xs text-admin-muted wrap-break-word">
                    {row.description}
                    {row.expectedDate
                        ? ` · ${overdue ? "venceu " : ""}${formatDayMonth(row.expectedDate)}`
                        : row.proposal?.liveAt === null && " · ganha data quando o site for ao ar"}
                </span>
                {overdue && (
                    <span className="block text-xs text-red-300">
                        {pluralDays(daysBetween(row.expectedDate!, today))} de atraso
                        {row.lastChargedAt && (
                            <span className="text-admin-muted"> · Cobrado em {formatDayMonth(row.lastChargedAt)}</span>
                        )}
                    </span>
                )}
            </Link>
            <span className="text-sm tabular-nums">{formatBRL(row.expectedAmount)}</span>
            {!overdue && <span className="text-xs text-admin-muted">{situationLabel(row, today)}</span>}
            <span className="ml-auto flex items-center gap-2">
                <EditReceivableButton row={item} subtitle={row.client.name} />
                {overdue && (
                    <ChargeLink
                        overdue
                        id={row.id}
                        phone={row.client.phoneNumber}
                        message={chargeMessage({ ...row, expectedDate: row.expectedDate! }, today)}
                    />
                )}
                <ReceiveButton row={item} subtitle={subtitle} today={today} />
            </span>
        </li>
    );
}

async function Recebidos({ month, clientId }: Filter) {
    const rows = (
        await db.query.receivables.findMany({
            where: { receivedDate: { isNotNull: true }, ...(clientId && { clientId }) },
            with: { client: { columns: { name: true } } },
            orderBy: { receivedDate: "desc", createdAt: "desc" },
        })
    ).filter((row) => !month || monthOf(row.receivedDate!) === month);

    if (rows.length === 0) {
        return <Empty title="Nada recebido ainda">Toque em Recebi quando o dinheiro cair na conta.</Empty>;
    }

    const months = [...new Set(rows.map((row) => monthOf(row.receivedDate!)))];
    return (
        <div className="mt-6 space-y-8">
            {months.map((key) => {
                const inMonth = rows.filter((row) => monthOf(row.receivedDate!) === key);
                return (
                    <Group
                        key={key}
                        title={capitalize(monthLabel(key))}
                        total={inMonth.reduce((total, row) => total + (row.receivedAmount ?? 0), 0)}
                    >
                        {inMonth.map((row) => (
                            <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                                <Link href={receivableHref(row)} className="min-w-0 flex-1 basis-48 hover:text-dourado">
                                    <span className="block text-sm font-medium wrap-break-word">{row.client.name}</span>
                                    <span className="block text-xs text-admin-muted wrap-break-word">
                                        {row.description} · {formatDayMonth(row.receivedDate!)}
                                        {row.method && ` · ${receiptMethodLabel[row.method]}`}
                                    </span>
                                </Link>
                                <span className="text-sm text-admin-success tabular-nums">{formatBRL(row.receivedAmount ?? 0)}</span>
                                <UndoReceiveButton id={row.id} />
                            </li>
                        ))}
                    </Group>
                );
            })}
        </div>
    );
}

function GroupTitle({ title, hint, total, alert }: { title: string; hint?: string; total: number; alert?: boolean }) {
    return (
        <h2 className={`mb-3 flex items-baseline justify-between gap-4 font-medium ${alert ? "text-rose-300" : ""}`}>
            <span>
                {title}
                {hint && <span className="text-sm font-normal text-admin-muted"> · {hint}</span>}
            </span>
            <span className="tabular-nums">{formatBRL(total)}</span>
        </h2>
    );
}

function Group({ title, total, alert, children }: { title: string; total: number; alert?: boolean; children: ReactNode }) {
    return (
        <section aria-label={title}>
            <GroupTitle title={title} total={total} alert={alert} />
            <ul className={`admin-card divide-y divide-white/[0.05] overflow-hidden ${alert ? "border-rose-300/25" : ""}`}>
                {children}
            </ul>
        </section>
    );
}

function Tile({
    label,
    alert,
    className = "",
    children,
}: {
    label: string;
    alert?: boolean;
    className?: string;
    children: ReactNode;
}) {
    return (
        <div className={`admin-card p-4 sm:p-5 ${className}`}>
            <dt className="text-sm text-admin-muted">{label}</dt>
            <dd className={`mt-1 font-display text-xl font-semibold tabular-nums sm:text-3xl ${alert ? "text-rose-300" : ""}`}>
                {children}
            </dd>
        </div>
    );
}

function Empty({ title, children }: { title: string; children: ReactNode }) {
    return (
        <div className="mt-6 rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center">
            <p>{title}</p>
            <p className="mt-1 text-sm text-admin-muted">{children}</p>
        </div>
    );
}

function ReceberSkeleton() {
    return (
        <div aria-hidden="true" className="mt-6 space-y-6">
            <div className="h-10 w-48 animate-pulse rounded-xl bg-white/[0.04]" />
            <div className="h-28 animate-pulse rounded-2xl bg-white/[0.04]" />
            <div className="h-48 animate-pulse rounded-2xl bg-white/[0.04]" />
        </div>
    );
}
