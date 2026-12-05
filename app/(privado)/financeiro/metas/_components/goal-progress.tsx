import { monthName } from "@/lib/dates";
import type { GoalData } from "@/lib/goal-data";
import { goalReached, missingLabel } from "@/lib/goals";
import { formatBRL } from "@/lib/proposal-calc";

// Barras da meta do mês, iguais no Resumo e na aba Metas.
export function GoalProgress({ data }: { data: GoalData }) {
    const { goal, result } = data;
    return (
        <>
            <div className="grid gap-4 sm:grid-cols-2 sm:gap-6">
                <Bar label="Projetos" text={`${result.projects} de ${goal.projects}`} value={result.projects} goal={goal.projects} />
                <Bar
                    label="Valor fechado"
                    text={
                        goal.value === null
                            ? `${formatBRL(result.value)} · sem meta de valor`
                            : `${formatBRL(result.value)} de ${formatBRL(goal.value)}`
                    }
                    value={result.value}
                    goal={goal.value}
                />
            </div>
            <p className="mt-4 text-sm font-medium tabular-nums">
                {goalReached(goal, result)
                    ? `Meta de ${monthName(data.current)} batida 🎉`
                    : missingLabel(goal, result, data.daysLeft)}
            </p>
        </>
    );
}

function Bar({ label, text, value, goal }: { label: string; text: string; value: number; goal: number | null }) {
    const percent = goal === null ? 0 : Math.min(100, (value / goal) * 100);
    return (
        <div className="text-sm">
            <p className="flex justify-between gap-3">
                <span className="text-admin-muted">{label}</span>
                <span className="text-right tabular-nums">{text}</span>
            </p>
            <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-white/[0.06]">
                <div
                    className={`h-full rounded-full ${percent >= 100 ? "bg-admin-success" : "bg-dourado"}`}
                    style={{ width: `${percent}%` }}
                />
            </div>
        </div>
    );
}

// "média recebida nos últimos 3 meses R$ 650,00 (13%) · receita recorrente R$ 29,90/mês"
export function longTermProgress({ average, recurring, settings }: GoalData) {
    const period = !average || average.months === 1 ? "no último mês" : `nos últimos ${average.months} meses`;
    const received = average
        ? `média recebida ${period} ${formatBRL(average.value)} (${Math.round((average.value / settings.longTermGoal) * 100)}%)`
        : "ainda sem um mês completo de recebimentos";
    return `${received} · receita recorrente ${formatBRL(recurring.total)}/mês`;
}
