import { dayOf, formatDayMonth, lastDayOfMonth } from "@/lib/dates";
import { addDays } from "@/lib/leads";
import { COURTESY_NOTICE_DAYS, planDates } from "@/lib/plans";
import { formatBRL } from "@/lib/proposal-calc";

// Prévia do plano que nasce de uma data "no ar": as mesmas contas que o servidor vai gravar.
export function PlanPreview({ liveAt, value, today }: { liveAt: string; value: number; today: string }) {
    const { courtesyEndsAt, billingStartsAt, dueDay } = planDates(liveAt);

    if (value > 0 && billingStartsAt <= today) {
        const overdue = billingStartsAt < today;
        return (
            <div className="rounded-xl border border-rose-300/30 bg-rose-300/[0.07] p-4 text-sm">
                <p className="text-rose-300">
                    A cortesia já terminou em {formatDayMonth(courtesyEndsAt)}. A 1ª mensalidade{" "}
                    {overdue ? "já está vencida" : "vence hoje"}.
                </p>
                <p className="mt-1.5 text-admin-muted">
                    O plano nasce Ativo. A mensalidade de {formatDayMonth(billingStartsAt)} entra em A receber
                    {overdue && " como atrasada"}.
                </p>
            </div>
        );
    }

    const february = lastDayOfMonth(`${Number(billingStartsAt.slice(0, 4)) + (billingStartsAt.slice(5, 7) > "02" ? 1 : 0)}-02`);
    const noticeFrom = addDays(billingStartsAt, -COURTESY_NOTICE_DAYS);

    return (
        <div className="rounded-xl border border-dourado/25 bg-dourado/[0.07] p-4 text-sm">
            <p className="mb-3 text-xs tracking-wider text-dourado uppercase">Plano mensal · {formatBRL(value)}</p>
            <dl className="space-y-2">
                <Line label="No ar">{formatDayMonth(liveAt)}</Line>
                <Line label="Cortesia até">{formatDayMonth(courtesyEndsAt)}</Line>
                {value > 0 ? (
                    <>
                        <Line label="1ª mensalidade" highlight>
                            {formatDayMonth(billingStartsAt)} · {formatBRL(value)}
                        </Line>
                        <Line label="Próximas">todo dia {dueDay}</Line>
                    </>
                ) : (
                    <Line label="Mensalidades">sem cobrança</Line>
                )}
            </dl>
            {value > 0 && (
                <p className="mt-3 text-xs text-admin-muted">
                    {dueDay > dayOf(february) && (
                        <>Em fevereiro vence no último dia do mês ({formatDayMonth(february)}). </>
                    )}
                    {noticeFrom > today
                        ? `Aviso de fim de cortesia no Hoje a partir de ${formatDayMonth(noticeFrom)}.`
                        : "O aviso de fim de cortesia já aparece no Hoje."}
                </p>
            )}
        </div>
    );
}

function Line({ label, highlight, children }: { label: string; highlight?: boolean; children: React.ReactNode }) {
    return (
        <div className="flex justify-between gap-3">
            <dt className="text-admin-muted">{label}</dt>
            <dd className={`tabular-nums ${highlight ? "text-dourado" : ""}`}>{children}</dd>
        </div>
    );
}
