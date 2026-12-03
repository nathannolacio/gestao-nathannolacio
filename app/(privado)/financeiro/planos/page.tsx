import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { db } from "@/db";
import { formatDayMonth, monthOf } from "@/lib/dates";
import { addDays, daysBetween, todayInSaoPaulo } from "@/lib/leads";
import { ensurePlanReceivables } from "@/lib/plan-receivables";
import { currentPrice, planStatus, type PlanStatus } from "@/lib/plans";
import { formatBRL } from "@/lib/proposal-calc";
import { PlanBadge } from "./_components/plan-badge";

export default function Planos() {
    return (
        <Suspense fallback={<PlanosSkeleton />}>
            <ListaPlanos />
        </Suspense>
    );
}

async function ListaPlanos() {
    await connection();
    const today = todayInSaoPaulo();
    await ensurePlanReceivables(today);

    const rows = await db.query.plans.findMany({
        with: {
            client: { columns: { id: true, name: true } },
            receivables: {
                where: { receivedDate: { isNull: true }, planMonth: { isNotNull: true }, expectedDate: { gte: today } },
                orderBy: { expectedDate: "asc" },
                limit: 1,
            },
        },
        orderBy: { billingStartsAt: "asc" },
    });

    const all = rows.map((plan) => ({
        ...plan,
        status: planStatus(plan, today),
        value: currentPrice(plan, today),
        next: plan.receivables[0] ?? null,
    }));
    const courtesy = all.filter((plan) => plan.status === "courtesy");
    const active = all
        .filter((plan) => plan.status === "active")
        .sort((a, b) => (a.next?.expectedDate ?? "9999").localeCompare(b.next?.expectedDate ?? "9999"));
    const cancelled = all
        .filter((plan) => plan.status === "cancelled")
        .sort((a, b) => b.cancelledAt!.localeCompare(a.cancelledAt!));
    const sum = (list: typeof all) => list.reduce((total, plan) => total + plan.value, 0);
    const nextToEnd = courtesy[0] ?? null;

    if (all.length === 0) {
        return (
            <div className="mt-6 rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center">
                <p>Nenhum plano ainda.</p>
                <p className="mt-1 text-sm text-admin-muted">
                    Marque um site no ar na ficha da proposta aprovada, ou crie um plano na ficha do cliente.
                </p>
            </div>
        );
    }

    return (
        <div className="mt-6 space-y-8">
            <dl className="grid gap-3 sm:grid-cols-3 lg:gap-4">
                <Tile label="Receita recorrente" hint={courtesy.length > 0 && `+ ${formatBRL(sum(courtesy))} em cortesia`}>
                    {formatBRL(sum(active))}
                    <span className="text-base font-normal text-admin-muted">/mês</span>
                </Tile>
                <Tile
                    label="Planos ativos"
                    hint={`${courtesy.length} em cortesia · ${cancelled.length} cancelado${cancelled.length === 1 ? "" : "s"}`}
                >
                    {active.length}
                </Tile>
                <Tile
                    label="Próxima cortesia a terminar"
                    hint={
                        nextToEnd &&
                        `${nextToEnd.client.name} · ${daysLeft(daysBetween(today, addDays(nextToEnd.billingStartsAt, -1)))}`
                    }
                >
                    {nextToEnd ? formatDayMonth(addDays(nextToEnd.billingStartsAt, -1)) : "—"}
                </Tile>
            </dl>

            {courtesy.length > 0 && (
                <Group title="Em cortesia">
                    {courtesy.map((plan) => (
                        <PlanRow
                            key={plan.id}
                            plan={plan}
                            badge={`Cortesia até ${formatDayMonth(addDays(plan.billingStartsAt, -1))}`}
                        />
                    ))}
                </Group>
            )}

            {active.length > 0 ? (
                <Group title="Ativos">
                    {active.map((plan) => (
                        <PlanRow key={plan.id} plan={plan} badge={plan.value === 0 ? "Ativo · sem cobrança" : "Ativo"} />
                    ))}
                </Group>
            ) : (
                <section aria-label="Ativos">
                    <h2 className="mb-3 font-medium">Ativos</h2>
                    <p className="rounded-xl border border-dashed border-admin-line px-4 py-6 text-sm text-admin-muted">
                        Nenhum plano ativo ainda.
                        {nextToEnd &&
                            ` O de ${nextToEnd.client.name} passa a Ativo sozinho em ${formatDayMonth(nextToEnd.billingStartsAt)}.`}
                    </p>
                </section>
            )}

            {cancelled.length > 0 && (
                <details>
                    <summary className="cursor-pointer font-medium text-admin-muted hover:text-admin-text">
                        Cancelados · {cancelled.length}
                    </summary>
                    <ul className="admin-card mt-3 divide-y divide-white/[0.05] overflow-hidden">
                        {cancelled.map((plan) => (
                            <PlanRow key={plan.id} plan={plan} badge={`Cancelado em ${formatDayMonth(plan.cancelledAt!)}`} />
                        ))}
                    </ul>
                </details>
            )}
        </div>
    );
}

function daysLeft(days: number) {
    if (days === 0) return "termina hoje";
    return days === 1 ? "falta 1 dia" : `faltam ${days} dias`;
}

function Tile({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
    return (
        <div className="admin-card p-4 sm:p-5">
            <dt className="text-sm text-admin-muted">{label}</dt>
            <dd className="mt-1 font-display text-2xl font-semibold tabular-nums sm:text-3xl">{children}</dd>
            {hint && <dd className="mt-1 text-xs text-admin-muted wrap-break-word">{hint}</dd>}
        </div>
    );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section aria-label={title}>
            <h2 className="mb-3 font-medium">{title}</h2>
            <ul className="admin-card divide-y divide-white/[0.05] overflow-hidden">{children}</ul>
        </section>
    );
}

type PlanRowProps = {
    plan: {
        client: { id: string; name: string };
        liveAt: string;
        billingStartsAt: string;
        status: PlanStatus;
        value: number;
        next: { expectedDate: string | null; planMonth: string | null } | null;
    };
    badge: string;
};

function PlanRow({ plan, badge }: PlanRowProps) {
    const first = plan.next?.planMonth === monthOf(plan.billingStartsAt);
    return (
        <li>
            <Link
                href={`/clientes/${plan.client.id}`}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 px-4 py-3 transition-colors duration-150 hover:bg-white/[0.03] md:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_7rem_minmax(0,1.2fr)]"
            >
                <div className="min-w-0">
                    <p className="text-sm font-medium wrap-break-word">{plan.client.name}</p>
                    <p className="text-xs text-admin-muted">Site · no ar desde {formatDayMonth(plan.liveAt)}</p>
                </div>
                <span className="text-right text-sm tabular-nums md:order-3">{formatBRL(plan.value)}</span>
                <span className="md:order-2">
                    <PlanBadge status={plan.status}>{badge}</PlanBadge>
                </span>
                <span className="text-right text-xs text-admin-muted md:order-4 md:text-sm">
                    {plan.next?.expectedDate
                        ? `${formatDayMonth(plan.next.expectedDate)}${first ? " · 1ª mensalidade" : ""}`
                        : "Sem vencimento"}
                </span>
            </Link>
        </li>
    );
}

function PlanosSkeleton() {
    return (
        <div aria-hidden="true" className="mt-6 space-y-6">
            <div className="h-28 animate-pulse rounded-2xl bg-white/[0.04]" />
            <div className="h-40 animate-pulse rounded-2xl bg-white/[0.04]" />
        </div>
    );
}
