// Regras de despesas (dinheiro que sai). Funções puras, usadas pelas telas, pelas actions e pelo schema do banco.
import { addMonths, capitalize, dateInMonth, dayOf, formatDayMonth, monthName, monthOf } from "./dates.ts";
import { formatBRL } from "./proposal-calc.ts";

export const expenseCategories = ["tools", "hosting", "ads", "equipment", "fees", "other"] as const;
export type ExpenseCategory = (typeof expenseCategories)[number];
export const expenseCategoryLabel: Record<ExpenseCategory, string> = {
    tools: "Ferramentas",
    hosting: "Hospedagem e domínios",
    ads: "Anúncios",
    equipment: "Equipamento",
    fees: "Taxas",
    other: "Outros",
};

export const expenseFrequencies = ["monthly", "yearly"] as const;
export type ExpenseFrequency = (typeof expenseFrequencies)[number];

// O que muda ao editar ou apagar uma despesa que repete.
export const expenseScopes = ["one", "following", "all"] as const;
export type ExpenseScope = (typeof expenseScopes)[number];

// Despesa sem fim é criada até o fim do 3º mês seguinte, como as mensalidades.
const MONTHS_AHEAD = 3;
// Limite de vezes de uma despesa com fim (10 anos de parcelas mensais).
export const MAX_OCCURRENCES = 120;

// Data de hoje ou passada conta como paga sozinha.
export function isPaid(date: string, today: string) {
    return date <= today;
}

export type SeriesRule = {
    frequency: ExpenseFrequency;
    anchorDate: string;
    anchorOccurrence: number;
    occurrences: number | null;
};

// Data da ocorrência `n`. O dia vem sempre da âncora, então 31/1 → 28/2 → 31/3 (não escorrega para 28).
export function occurrenceDate(rule: Omit<SeriesRule, "occurrences">, n: number) {
    const step = rule.frequency === "monthly" ? 1 : 12;
    const month = addMonths(monthOf(rule.anchorDate), (n - rule.anchorOccurrence) * step);
    return dateInMonth(month, dayOf(rule.anchorDate));
}

// Ocorrências que faltam criar depois da `generated`. Com fim, todas de uma vez; sem fim, só os próximos meses.
export function missingOccurrences(rule: SeriesRule & { generated: number }, today: string) {
    const horizon = addMonths(monthOf(today), MONTHS_AHEAD);
    const missing: { occurrence: number; date: string }[] = [];
    for (let n = rule.generated + 1; rule.occurrences === null || n <= rule.occurrences; n++) {
        const date = occurrenceDate(rule, n);
        if (rule.occurrences === null && monthOf(date) > horizon) break;
        missing.push({ occurrence: n, date });
    }
    return missing;
}

// Próxima ocorrência ainda não paga: entre as já criadas ou, se não houver (anual), a que o calendário vai criar.
export function nextOccurrence(
    rule: SeriesRule & { generated: number },
    rows: { occurrence: number | null; date: string }[],
    today: string,
) {
    const [created] = rows
        .filter((row) => row.occurrence !== null && !isPaid(row.date, today))
        .sort((a, b) => (a.date < b.date ? -1 : 1));
    if (created) return { occurrence: created.occurrence!, date: created.date };
    const n = rule.generated + 1;
    if (rule.occurrences !== null && n > rule.occurrences) return null;
    return { occurrence: n, date: occurrenceDate(rule, n) };
}

// "5/12" no ano de hoje, "1/12/2027" em outro ano.
export function shortDate(date: string, today: string) {
    return date.slice(0, 4) === today.slice(0, 4) ? formatDayMonth(date) : `${formatDayMonth(date)}/${date.slice(0, 4)}`;
}

// "Todo mês, dia 5 · sem fim".
export function frequencyLabel(rule: SeriesRule, today: string) {
    const when =
        rule.frequency === "monthly"
            ? `Todo mês, dia ${dayOf(rule.anchorDate)}`
            : `Todo ano, ${formatDayMonth(rule.anchorDate)}`;
    const end = rule.occurrences === null ? "sem fim" : `até ${shortDate(occurrenceDate(rule, rule.occurrences), today)}`;
    return `${when} · ${end}`;
}

// Frase abaixo do botão Salvar: "↻ Todo dia 5, R$ 115,00, sem fim".
export function repeatPreview(
    input: { amount: number; date: string; frequency: ExpenseFrequency; occurrences: number | null },
    today: string,
) {
    const rule = { ...input, anchorDate: input.date, anchorOccurrence: 1 };
    const when =
        input.frequency === "monthly" ? `Todo dia ${dayOf(input.date)}` : `Todo ano em ${formatDayMonth(input.date)}`;
    const end =
        input.occurrences === null
            ? "sem fim"
            : `${input.occurrences} vezes, até ${shortDate(occurrenceDate(rule, input.occurrences), today)}`;
    return `↻ ${when}, ${formatBRL(input.amount)}, ${end}`;
}

// Explicação de cada opção de "Aplicar a mudança em".
export function scopeHint(
    scope: ExpenseScope,
    input: { date: string; amount: number; seriesAmount: number; frequency: ExpenseFrequency; hasNext: boolean },
) {
    if (scope === "following") return `A partir de ${formatDayMonth(input.date)}; as anteriores não mudam`;
    if (scope === "all") return "Inclusive as já pagas";
    const month = monthOf(input.date);
    const [here, next] =
        input.frequency === "monthly"
            ? [capitalize(monthName(month)), monthName(addMonths(month, 1))]
            : [month.slice(0, 4), String(Number(month.slice(0, 4)) + 1)];
    if (!input.hasNext) return `${here} fica ${formatBRL(input.amount)}`;
    return `${here} fica ${formatBRL(input.amount)}; ${next} continua ${formatBRL(input.seriesAmount)}`;
}

type ExpenseLike = { amount: number; date: string; category: ExpenseCategory };

export function expenseTotals(rows: ExpenseLike[], today: string) {
    const total = rows.reduce((sum, row) => sum + row.amount, 0);
    const paid = rows.reduce((sum, row) => sum + (isPaid(row.date, today) ? row.amount : 0), 0);
    return { total, paid, planned: total - paid };
}

// Categorias com valor, da maior para a menor.
export function byCategory(rows: ExpenseLike[]) {
    return expenseCategories
        .map((category) => ({
            category,
            total: rows.reduce((sum, row) => sum + (row.category === category ? row.amount : 0), 0),
        }))
        .filter((group) => group.total > 0)
        .sort((a, b) => b.total - a.total);
}
