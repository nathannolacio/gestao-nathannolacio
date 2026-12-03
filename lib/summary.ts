// Contas do Resumo do Financeiro. Funções puras: recebem as linhas do banco e o dia de hoje.
import { addMonths, monthOf, pluralDays } from "./dates.ts";
import { isPaid } from "./expenses.ts";
import { daysBetween } from "./leads.ts";

export type ReceivedRow = { receivedDate: string; receivedAmount: number; isPlan: boolean };
export type OpenRow = { expectedDate: string | null; expectedAmount: number };
export type ExpenseRow = { date: string; amount: number };

const sum = <T>(rows: T[], value: (row: T) => number) => rows.reduce((total, row) => total + value(row), 0);

// O que de fato aconteceu no mês: recebido pela data em que caiu e despesas já pagas.
export function realized(month: string, data: { received: ReceivedRow[]; expenses: ExpenseRow[] }, today: string) {
    const inMonth = data.received.filter((row) => monthOf(row.receivedDate) === month);
    const received = sum(inMonth, (row) => row.receivedAmount);
    const fromPlans = sum(inMonth, (row) => (row.isPlan ? row.receivedAmount : 0));
    const spent = sum(data.expenses, (row) => (monthOf(row.date) === month && isPaid(row.date, today) ? row.amount : 0));
    return {
        received,
        spent,
        left: received - spent,
        // Nulo quando nada entrou: não existe porcentagem de zero.
        planShare: received > 0 ? Math.round((fromPlans / received) * 100) : null,
    };
}

// Em aberto agora: o que ainda vence neste mês (hoje incluído), tudo que atrasou e o que não tem data.
export function openTotals(open: OpenRow[], today: string) {
    const month = monthOf(today);
    return {
        thisMonth: sum(open, (row) =>
            row.expectedDate !== null && row.expectedDate >= today && monthOf(row.expectedDate) === month
                ? row.expectedAmount
                : 0,
        ),
        overdue: sum(open, (row) => (row.expectedDate !== null && row.expectedDate < today ? row.expectedAmount : 0)),
        undated: sum(open, (row) => (row.expectedDate === null ? row.expectedAmount : 0)),
    };
}

// Mês atual + 3. No atual entra o que já caiu, o que falta e todo o atrasado; nos próximos, só o previsto por data.
export function forecast(data: { received: ReceivedRow[]; open: OpenRow[]; expenses: ExpenseRow[] }, today: string) {
    const current = monthOf(today);
    const totals = openTotals(data.open, today);
    let accumulated = 0;
    return [0, 1, 2, 3].map((ahead) => {
        const month = addMonths(current, ahead);
        const comesIn =
            ahead === 0
                ? realized(month, data, today).received + totals.thisMonth + totals.overdue
                : sum(data.open, (row) =>
                      row.expectedDate !== null && monthOf(row.expectedDate) === month ? row.expectedAmount : 0,
                  );
        const goesOut = sum(data.expenses, (row) => (monthOf(row.date) === month ? row.amount : 0));
        const left = comesIn - goesOut;
        accumulated += left;
        return { month, comesIn, goesOut, left, accumulated };
    });
}

// Até onde a seta "mês anterior" vai: o primeiro mês com algum recebimento ou despesa.
export function firstMonth(data: { received: ReceivedRow[]; open: OpenRow[]; expenses: ExpenseRow[] }, today: string) {
    const months = [
        ...data.received.map((row) => monthOf(row.receivedDate)),
        ...data.open.flatMap((row) => (row.expectedDate ? [monthOf(row.expectedDate)] : [])),
        ...data.expenses.map((row) => monthOf(row.date)),
        monthOf(today),
    ];
    return months.reduce((first, month) => (month < first ? month : first));
}

// "há 5 dias", "hoje".
export function daysAgo(date: string, today: string) {
    const days = daysBetween(date, today);
    return days <= 0 ? "hoje" : `há ${pluralDays(days)}`;
}

// Média recebida nos últimos 3 meses completos, ou em quantos existirem. Nulo se ainda não há mês completo.
export function averageReceived(received: ReceivedRow[], first: string, today: string) {
    const current = monthOf(today);
    const months = [1, 2, 3].map((back) => addMonths(current, -back)).filter((month) => month >= first);
    if (months.length === 0) return null;
    const total = sum(received, (row) => (months.includes(monthOf(row.receivedDate)) ? row.receivedAmount : 0));
    return { months: months.length, value: Math.round(total / months.length) };
}
