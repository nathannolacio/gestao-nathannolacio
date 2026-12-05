import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { addMonths, capitalize, formatDayMonth, monthLabel, monthName } from "@/lib/dates";
import { getGoalData, type GoalData } from "@/lib/goal-data";
import {
    goalOutcome,
    hoursAndMinutes,
    hoursDecimal,
    pluralProjects,
    PRICE_STEP_PERCENT,
    suggestGoal,
    suggestionLabel,
    suggestionOrigin,
} from "@/lib/goals";
import { todayInSaoPaulo } from "@/lib/leads";
import { formatBRL } from "@/lib/proposal-calc";
import { EditCapacityButton, EditGoalButton, EditLongTermButton } from "./_components/goal-forms";
import { GoalProgress, longTermProgress } from "./_components/goal-progress";

export default function Metas() {
    return (
        <Suspense fallback={<MetasSkeleton />}>
            <Conteudo />
        </Suspense>
    );
}

async function Conteudo() {
    await connection();
    const data = await getGoalData(todayInSaoPaulo());
    const { goal, settings } = data;
    const month = monthName(data.current);

    return (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <Card
                title={`Meta de ${month}`}
                className="admin-card-featured lg:col-span-2"
                action={
                    <EditGoalButton
                        month={data.current}
                        monthLabel={month}
                        projects={goal.projects}
                        value={goal.value}
                        suggestion={suggestionLabel(data.suggestion)}
                    />
                }
            >
                <GoalProgress data={data} />
                <p className="mt-2 text-sm text-admin-muted tabular-nums">
                    {suggestionOrigin(data.previousMonth, data.previous, data.capacity.projects)}
                </p>
            </Card>

            <NextStep data={data} />

            <Card title="Meta de longo prazo" action={<EditLongTermButton value={settings.longTermGoal} />}>
                <p className="font-display text-2xl font-semibold tabular-nums">
                    {formatBRL(settings.longTermGoal)}
                    <span className="text-base font-normal text-admin-muted">/mês</span>
                </p>
                <p className="mt-2 text-sm text-admin-muted tabular-nums">{capitalize(longTermProgress(data))}</p>
            </Card>

            <CapacityCard data={data} />
            <AverageTime data={data} />
            <History data={data} />
        </div>
    );
}

function Card({
    title,
    action,
    className = "",
    children,
}: {
    title: ReactNode;
    action?: ReactNode;
    className?: string;
    children: ReactNode;
}) {
    return (
        <section className={`admin-card p-4 sm:p-5 ${className}`}>
            <div className="mb-3 flex min-h-8 items-center justify-between gap-3">
                <h2 className="font-medium">{title}</h2>
                {action}
            </div>
            {children}
        </section>
    );
}

// O que a regra vai sugerir no mês que vem se a meta deste for batida.
function NextStep({ data }: { data: GoalData }) {
    const { goal, capacity } = data;
    // Só a quantidade interessa aqui; o ticket depende de como o mês fechar.
    const next = suggestGoal({ projects: goal.projects, value: goal.projects }, capacity.projects);
    return (
        <Card title="Próximo degrau">
            <p className="text-sm">
                Se {monthName(data.current)} fechar {pluralProjects(goal.projects)}, a sugestão de{" "}
                {monthName(addMonths(data.current, 1))} é:{" "}
                <strong className="font-medium text-dourado">{pluralProjects(next.projects)}</strong>
                {next.atLimit ? ` (seu limite de horas) e ticket ${PRICE_STEP_PERCENT}% maior.` : " no mesmo ticket médio."}
            </p>
            {next.atLimit && <p className="mt-2 text-sm text-admin-muted">Seu limite de horas: o degrau agora é preço.</p>}
        </Card>
    );
}

function CapacityCard({ data }: { data: GoalData }) {
    const { capacity, settings, recurring, measured } = data;
    return (
        <Card
            title="Capacidade"
            action={
                <EditCapacityButton
                    settings={{
                        weeklyMinutes: settings.weeklyMinutes,
                        paidPercent: settings.paidPercent,
                        projectMinutes: settings.projectMinutes,
                        planMinutes: settings.planMinutes,
                    }}
                    plans={recurring.plans}
                    measured={measured.map((project) => project.minutes)}
                />
            }
        >
            <p>
                {capacity.projects === 1 ? "Cabe" : "Cabem"} {pluralProjects(capacity.projects)} por mês nas suas horas.
            </p>
            <details className="mt-3 text-sm">
                <summary className="cursor-pointer text-dourado hover:underline">Ver a conta</summary>
                <ul className="mt-2 space-y-1 text-admin-muted tabular-nums">
                    <li>
                        {hoursDecimal(settings.weeklyMinutes)}/semana × 4,33 × {settings.paidPercent}% pagas ={" "}
                        {hoursDecimal(capacity.paidMinutes, true)}
                    </li>
                    <li>
                        − {recurring.plans} {recurring.plans === 1 ? "plano" : "planos"} × {hoursDecimal(settings.planMinutes)} ={" "}
                        {hoursDecimal(capacity.freeMinutes, true)}
                    </li>
                    <li>
                        ÷ {hoursDecimal(capacity.projectMinutes)} por projeto = {pluralProjects(capacity.projects)}
                    </li>
                </ul>
            </details>
        </Card>
    );
}

function AverageTime({ data }: { data: GoalData }) {
    const { measured, capacity } = data;
    return (
        <Card
            title="Tempo médio por projeto"
            action={
                measured.length > 0 &&
                measured.length < 3 && (
                    <span className="rounded-full border border-dourado/40 px-2.5 py-0.5 text-xs whitespace-nowrap text-dourado">
                        média ainda instável
                    </span>
                )
            }
        >
            <p>
                <span className="font-display text-2xl font-semibold">{hoursAndMinutes(capacity.projectMinutes)}</span>
                {measured.length > 0 && (
                    <span className="text-sm text-admin-muted">
                        {" "}
                        {measured.length === 1 ? "(1 projeto medido)" : `(média de ${measured.length} projetos)`}
                    </span>
                )}
            </p>
            {measured.length === 0 ? (
                <p className="mt-2 text-sm text-admin-muted">
                    Estimativa: meça os próximos projetos. Informe as horas ao marcar um site no ar.
                </p>
            ) : (
                <ul className="mt-3 divide-y divide-white/[0.05] text-sm">
                    {measured.map((project) => (
                        <li key={project.id}>
                            <Link href={`/propostas/${project.id}`} className="flex justify-between gap-4 py-2 hover:text-dourado">
                                <span className="min-w-0 wrap-break-word">
                                    {project.name} <span className="text-admin-muted">· no ar {formatDayMonth(project.liveAt)}</span>
                                </span>
                                <span className="shrink-0 tabular-nums">{hoursAndMinutes(project.minutes)}</span>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </Card>
    );
}

const outcome = {
    both: { mark: "✓", label: "as metas foram batidas", tone: "text-admin-success" },
    one: { mark: "½", label: "uma das metas foi batida", tone: "text-dourado" },
    none: { mark: "✗", label: "nenhuma meta foi batida", tone: "text-rose-300" },
};

const columns = "sm:grid-cols-[1.2fr_1.2fr_1.2fr_7rem]";

function History({ data }: { data: GoalData }) {
    return (
        <Card title="Histórico" className="lg:col-span-2">
            <div aria-hidden="true" className={`hidden gap-4 pb-1 text-xs text-admin-muted sm:grid ${columns}`}>
                <span>Mês</span>
                <span>Meta</span>
                <span>Realizado</span>
                <span className="text-right">Resultado</span>
            </div>
            <ul className="divide-y divide-white/[0.05] text-sm">
                {data.history.map(({ month, goal, result }) => {
                    const end = goal && month !== data.current ? outcome[goalOutcome(goal, result)] : null;
                    return (
                        <li key={month} className={`grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 py-2.5 tabular-nums ${columns}`}>
                            <span className="font-medium">
                                {capitalize(month.slice(0, 4) === data.current.slice(0, 4) ? monthName(month) : monthLabel(month))}
                            </span>
                            <span className="text-admin-muted max-sm:order-3 max-sm:col-span-2">
                                <span className="sm:sr-only">Meta: </span>
                                {goal ? pair(goal) : "sem meta"}
                            </span>
                            <span className="max-sm:order-4 max-sm:col-span-2">
                                <span className="text-admin-muted sm:sr-only">Realizado: </span>
                                {pair(result)}
                            </span>
                            <span className={`text-right ${end ? end.tone : "text-admin-muted"}`}>
                                {end ? (
                                    <>
                                        <span aria-hidden="true">{end.mark}</span>
                                        <span className="sr-only">{end.label}</span>
                                    </>
                                ) : goal ? (
                                    "em andamento"
                                ) : (
                                    "—"
                                )}
                            </span>
                        </li>
                    );
                })}
            </ul>
            <p className="mt-3 text-xs text-admin-muted">Meses fechados: ✓ as duas metas batidas · ½ uma · ✗ nenhuma</p>
        </Card>
    );
}

// "3 / R$ 1.870,95"
function pair(row: { projects: number; value: number | null }) {
    return row.value === null ? pluralProjects(row.projects) : `${row.projects} / ${formatBRL(row.value)}`;
}

function MetasSkeleton() {
    return (
        <div aria-hidden="true" className="mt-6 space-y-6">
            <div className="h-40 animate-pulse rounded-2xl bg-white/[0.04]" />
            <div className="h-48 animate-pulse rounded-2xl bg-white/[0.04]" />
        </div>
    );
}
