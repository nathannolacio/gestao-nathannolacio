import Link from "next/link";
import { formatDayMonth } from "@/lib/dates";
import { addDays } from "@/lib/leads";
import { currentPrice, planStatus, type PlanPrice } from "@/lib/plans";
import { hoursAndMinutes } from "@/lib/goals";
import { formatBRL } from "@/lib/proposal-calc";
import { HoursButton, LiveDateButton, NewPlanButton, UnsetLiveButton } from "../../financeiro/planos/_components/live-buttons";

type ProjectSectionProps = {
    proposal: { id: string; title: string; liveAt: string | null; hostingMonthly: number | null; workedMinutes: number | null };
    client: { id: string; name: string };
    plan: {
        billingStartsAt: string;
        cancelledAt: string | null;
        prices: PlanPrice[];
        hasReceipts: boolean;
    } | null;
    today: string;
};

// Bloco "Projeto" da proposta aprovada: em execução até o site ir ao ar; depois, a data e o plano mensal.
export function ProjectSection({ proposal, client, plan, today }: ProjectSectionProps) {
    const subtitle = `${client.name} · ${proposal.title}`;
    const live = proposal.liveAt;

    return (
        <section aria-labelledby="projeto" className={`admin-card mt-6 p-4 sm:p-5 ${live ? "" : "admin-card-featured"}`}>
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1 basis-72">
                    <div className="flex flex-wrap items-center gap-3">
                        <h2 id="projeto" className="font-display text-lg font-medium">
                            Projeto
                        </h2>
                        <span
                            className={`rounded-full border px-2.5 py-0.5 text-xs ${
                                live ? "border-admin-success/50 text-admin-success" : "border-dourado/50 text-dourado"
                            }`}
                        >
                            {live ? `No ar desde ${formatDayMonth(live)}` : "Em execução"}
                        </span>
                    </div>

                    {!live && (
                        <p className="mt-2 text-sm text-admin-muted">
                            Em execução desde a aprovação.{" "}
                            {proposal.hostingMonthly === null
                                ? "Sem plano mensal previsto na proposta."
                                : `Plano mensal previsto na proposta: ${formatBRL(proposal.hostingMonthly)}/mês, começa quando o site for ao ar.`}
                        </p>
                    )}
                    {live && (
                        <p className="mt-2 text-sm text-admin-muted">
                            Horas gastas: {proposal.workedMinutes === null ? "—" : hoursAndMinutes(proposal.workedMinutes)}{" "}
                            <HoursButton proposalId={proposal.id} subtitle={subtitle} minutes={proposal.workedMinutes} />
                        </p>
                    )}
                    {live && !plan && <p className="mt-2 text-sm text-admin-muted">Sem plano mensal</p>}
                    {live && plan && (
                        <>
                            <p className="mt-2 text-sm text-admin-muted">{planLine(plan, today)}</p>
                            <Link href={`/clientes/${client.id}`} className="mt-1 inline-block text-sm text-dourado hover:underline">
                                Ver plano na ficha do cliente →
                            </Link>
                        </>
                    )}
                </div>

                <div className="flex flex-wrap gap-2">
                    {live && !plan && (
                        <NewPlanButton
                            primary
                            label="Criar plano"
                            proposalId={proposal.id}
                            liveAt={live}
                            subtitle={subtitle}
                            today={today}
                        />
                    )}
                    <LiveDateButton
                        proposalId={proposal.id}
                        subtitle={subtitle}
                        today={today}
                        liveAt={live}
                        planValue={plan ? currentPrice(plan, today) : live ? null : proposal.hostingMonthly}
                        locked={plan !== null && (plan.hasReceipts || plan.cancelledAt !== null)}
                    />
                    {live && !plan?.hasReceipts && <UnsetLiveButton proposalId={proposal.id} hasPlan={plan !== null} />}
                </div>
            </div>
        </section>
    );
}

// "Plano mensal: R$ 29,90 · Cortesia até 2/1 · 1ª mensalidade em 3/1"
function planLine(plan: NonNullable<ProjectSectionProps["plan"]>, today: string) {
    const value = currentPrice(plan, today);
    const parts = [`Plano mensal: ${formatBRL(value)}`];
    switch (planStatus(plan, today)) {
        case "courtesy":
            parts.push(`Cortesia até ${formatDayMonth(addDays(plan.billingStartsAt, -1))}`);
            if (value > 0) parts.push(`1ª mensalidade em ${formatDayMonth(plan.billingStartsAt)}`);
            break;
        case "active":
            parts.push(value > 0 ? "Ativo" : "Ativo, sem cobrança");
            break;
        case "cancelled":
            parts.push(`Cancelado em ${formatDayMonth(plan.cancelledAt!)}`);
    }
    return parts.join(" · ");
}
