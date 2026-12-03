import Link from "next/link";
import type { plans, receivables } from "@/db/schema";
import { formatDayMonth, monthOf } from "@/lib/dates";
import { addDays } from "@/lib/leads";
import { cancelReasonLabel, currentPrice, planStatus } from "@/lib/plans";
import { formatBRL } from "@/lib/proposal-calc";
import { PlanActions } from "./plan-actions";
import { PlanBadge } from "./plan-badge";

type PlanCardProps = {
    plan: typeof plans.$inferSelect & {
        proposal: { title: string } | null;
        receivables: (typeof receivables.$inferSelect)[];
    };
    clientName: string;
    today: string;
};

// Quantas mensalidades futuras a ficha do cliente mostra.
const UPCOMING = 3;

// Um cartão por plano (cliente com dois sites tem dois).
export function PlanCard({ plan, clientName, today }: PlanCardProps) {
    const status = planStatus(plan, today);
    const value = currentPrice(plan, today);
    const title = plan.proposal?.title ?? "Site fechado fora do sistema";

    const open = plan.receivables
        .filter((row) => row.receivedDate === null && row.expectedDate !== null && row.planMonth !== null)
        .map((row) => ({ id: row.id, month: row.planMonth!, date: row.expectedDate!, value: row.expectedAmount }))
        .sort((a, b) => a.date.localeCompare(b.date));
    // Atrasadas aparecem sempre; das futuras, só as próximas.
    const shown = [
        ...open.filter((due) => due.date < today),
        ...open.filter((due) => due.date >= today).slice(0, UPCOMING),
    ];

    return (
        <section aria-label={`Plano mensal: ${title}`} className="admin-card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-medium">Plano mensal</h2>
                <PlanBadge status={status}>
                    {status === "active" && value === 0 ? "Ativo · sem cobrança" : undefined}
                </PlanBadge>
            </div>
            <p className="mt-3">
                <span className="font-display text-xl font-semibold tabular-nums">{formatBRL(value)}</span>
                <span className="text-sm text-admin-muted">
                    /mês{value > 0 && status !== "cancelled" && ` · vence todo dia ${plan.dueDay}`}
                </span>
            </p>
            <p className="mt-1 text-sm text-admin-muted wrap-break-word">
                {title} · No ar desde {formatDayMonth(plan.liveAt)}
                {status !== "cancelled" && ` · cortesia até ${formatDayMonth(addDays(plan.billingStartsAt, -1))}`}
            </p>
            {plan.courtesyNoticeAt && status !== "cancelled" && (
                <p className="mt-1 text-sm text-admin-muted">Cliente avisado em {formatDayMonth(plan.courtesyNoticeAt)}</p>
            )}
            {plan.cancelledAt && (
                <p className="mt-1 text-sm text-admin-muted wrap-break-word">
                    Cancelado em {formatDayMonth(plan.cancelledAt)}
                    {plan.cancelReason &&
                        `: ${plan.cancelReason === "other" ? plan.cancelNote : cancelReasonLabel[plan.cancelReason]}`}
                </p>
            )}

            {shown.length > 0 && (
                <div className="mt-4 border-t border-admin-line pt-3">
                    <h3 className="text-xs text-admin-muted">
                        {status === "cancelled" ? "Ainda a receber" : "Próximas mensalidades"}
                    </h3>
                    <ul className="mt-1 divide-y divide-admin-line">
                        {shown.map((due) => (
                            <li key={due.id} className="flex flex-wrap items-baseline gap-x-3 py-2 text-sm">
                                <span className="min-w-0 flex-1 tabular-nums">
                                    {formatDayMonth(due.date)}
                                    {due.month === monthOf(plan.billingStartsAt) && (
                                        <span className="text-admin-muted"> · 1ª mensalidade</span>
                                    )}
                                </span>
                                <span className="tabular-nums">{formatBRL(due.value)}</span>
                                <span className={due.date < today ? "text-red-300" : "text-admin-muted"}>
                                    {due.date < today ? "Atrasada" : due.date === today ? "Vence hoje" : "Prevista"}
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            <Link
                href={`/financeiro/receber?cliente=${plan.clientId}`}
                className="mt-3 inline-block text-sm text-dourado hover:underline"
            >
                Ver todos os recebimentos →
            </Link>

            {status !== "cancelled" && (
                <div className="mt-4">
                    <PlanActions
                        planId={plan.id}
                        today={today}
                        value={value}
                        dueDay={plan.dueDay}
                        billingStartsAt={plan.billingStartsAt}
                        openDues={open.map((due) => ({ date: due.date, value: due.value }))}
                        subtitle={`${clientName} · ${title}`}
                    />
                </div>
            )}
        </section>
    );
}
