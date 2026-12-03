// Regras das Metas: capacidade em horas, sugestão do mês, resultado e tempo por projeto. Funções puras.
// Horas são guardadas em MINUTOS inteiros (7,5 h = 450), pelo mesmo motivo do dinheiro em centavos.
import { monthName, pluralDays } from "./dates.ts";
import { formatBRL } from "./proposal-calc.ts";

// Aumento de ticket sugerido quando não cabem mais projetos nas horas.
export const PRICE_STEP_PERCENT = 20;

// Semanas por mês × 100 (4,33), para a conta ficar em inteiros.
const WEEKS_PER_MONTH_X100 = 433;

export type Capacity = {
    weeklyMinutes: number;
    // Parte das horas que é trabalho pago (o resto é venda, gestão e estudo).
    paidPercent: number;
    // Estimativa manual: só vale enquanto nenhum projeto foi medido.
    projectMinutes: number;
    planMinutes: number;
};

export const defaultSettings = {
    weeklyMinutes: 16 * 60,
    paidPercent: 50,
    projectMinutes: 10 * 60,
    planMinutes: 72,
    longTermGoal: 500_000,
};

// "7,5" ou "7.5" → 450. Nulo se não for um número com até uma casa decimal.
export function parseHours(text: string) {
    const match = /^(\d{1,3})(?:[.,](\d))?$/.exec(text.trim());
    return match ? Number(match[1]) * 60 + Number(match[2] ?? 0) * 6 : null;
}

// 450 → "7,5" (campo de formulário).
export function minutesToInput(minutes: number) {
    return String(Math.round(minutes / 6) / 10).replace(".", ",");
}

// 2006,4 → "33,44 h"; 600 → "10 h".
export function hoursDecimal(minutes: number, fixed = false) {
    const text = (minutes / 60).toLocaleString("pt-BR", {
        minimumFractionDigits: fixed ? 2 : 0,
        maximumFractionDigits: 2,
        useGrouping: false,
    });
    return `${text} h`;
}

// 510 → "8 h 30 min".
export function hoursAndMinutes(minutes: number) {
    const total = Math.round(minutes);
    const hours = Math.floor(total / 60);
    const rest = total % 60;
    return [hours > 0 && `${hours} h`, (rest > 0 || hours === 0) && `${rest} min`].filter(Boolean).join(" ");
}

// Quantos projetos cabem no mês. `measured` = minutos gastos nos projetos medidos (vazio = usa a estimativa).
export function capacityOf(settings: Capacity, plans: number, measured: number[]) {
    const paidX10000 = settings.weeklyMinutes * WEEKS_PER_MONTH_X100 * settings.paidPercent;
    const freeX10000 = paidX10000 - plans * settings.planMinutes * 10_000;
    const spent = measured.length > 0 ? measured.reduce((sum, minutes) => sum + minutes, 0) : settings.projectMinutes;
    const count = Math.max(measured.length, 1);
    return {
        paidMinutes: paidX10000 / 10_000,
        plansMinutes: plans * settings.planMinutes,
        freeMinutes: freeX10000 / 10_000,
        projectMinutes: spent / count,
        projects: Math.max(1, Math.floor((freeX10000 * count) / (spent * 10_000))),
    };
}

export type MonthResult = { projects: number; value: number };
export type Goal = { projects: number; value: number | null };

export function averageTicket(result: MonthResult) {
    return result.projects > 0 ? Math.round(result.value / result.projects) : null;
}

// Um projeto a mais que o mês anterior, no mesmo ticket. Quando já não cabe, o degrau passa a ser preço.
export function suggestGoal(previous: MonthResult, capacity: number): Goal & { atLimit: boolean } {
    const ticket = averageTicket(previous);
    if (ticket === null) return { projects: 1, value: null, atLimit: false };
    const atLimit = previous.projects + 1 > capacity;
    const projects = Math.min(previous.projects + 1, capacity);
    const value = Math.round((projects * ticket * (atLimit ? 100 + PRICE_STEP_PERCENT : 100)) / 100);
    return { projects, value, atLimit };
}

export function pluralProjects(count: number) {
    return `${count} ${count === 1 ? "projeto" : "projetos"}`;
}

// De onde veio a sugestão deste mês.
export function suggestionOrigin(previousMonth: string, previous: MonthResult, capacity: number) {
    const name = monthName(previousMonth);
    const ticket = averageTicket(previous);
    if (ticket === null) return `Sugerida: ${name} não fechou nenhum projeto, então o degrau é 1. O valor fica com você.`;
    const closed = `${name} fechou ${pluralProjects(previous.projects)}`;
    const average = `ticket médio de ${name} ${formatBRL(ticket)}`;
    return suggestGoal(previous, capacity).atLimit
        ? `Sugerida: ${closed} · ${average} + ${PRICE_STEP_PERCENT}%. Seu limite de horas: o degrau agora é preço.`
        : `Sugerida: ${closed} (+1) · ${average}`;
}

export function suggestionLabel(goal: Goal) {
    return goal.value === null ? pluralProjects(goal.projects) : `${pluralProjects(goal.projects)} e ${formatBRL(goal.value)}`;
}

export function goalReached(goal: Goal, result: MonthResult) {
    return result.projects >= goal.projects && (goal.value === null || result.value >= goal.value);
}

// "Faltam 2 projetos e R$ 1.423,65 em 29 dias." `days` inclui hoje.
export function missingLabel(goal: Goal, result: MonthResult, days: number) {
    const projects = Math.max(0, goal.projects - result.projects);
    const value = Math.max(0, (goal.value ?? 0) - result.value);
    const parts = [projects > 0 && pluralProjects(projects), value > 0 && formatBRL(value)].filter(Boolean);
    return `${parts.length > 1 || projects > 1 ? "Faltam" : "Falta"} ${parts.join(" e ")} em ${pluralDays(days)}.`;
}

// Mês fechado: as duas metas, uma ou nenhuma. Sem meta de valor, só os projetos contam.
export function goalOutcome(goal: Goal, result: MonthResult): "both" | "one" | "none" {
    const hits = [result.projects >= goal.projects, ...(goal.value === null ? [] : [result.value >= goal.value])];
    return hits.every(Boolean) ? "both" : hits.some(Boolean) ? "one" : "none";
}
