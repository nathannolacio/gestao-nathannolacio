// Regras de recebimentos (dinheiro que entra). Funções puras, usadas pelas telas e pelas actions.
import { formatDayMonth } from "./dates.ts";
import { addDays, daysBetween } from "./leads.ts";
import { formatBRL, installmentAmount, pixTotal, splitPayment } from "./proposal-calc.ts";

export const receiptMethods = ["pix", "asaas_card", "asaas_boleto", "asaas_pix", "cash", "other"] as const;
export type ReceiptMethod = (typeof receiptMethods)[number];
export const receiptMethodLabel: Record<ReceiptMethod, string> = {
    pix: "Pix direto",
    asaas_card: "Asaas (cartão)",
    asaas_boleto: "Asaas (boleto)",
    asaas_pix: "Asaas (Pix)",
    cash: "Dinheiro",
    other: "Outro",
};

// A partir de quantos dias de atraso o contrato permite suspender o serviço.
export const SUSPEND_AFTER_DAYS = 15;

export type ReceivableSituation = "received" | "undated" | "overdue" | "expected";

type Dates = { expectedDate: string | null; receivedDate: string | null };

export function situationOf(row: Dates, today: string): ReceivableSituation {
    if (row.receivedDate !== null) return "received";
    if (row.expectedDate === null) return "undated";
    return row.expectedDate < today ? "overdue" : "expected";
}

// "Previsto", "Atrasado há 3 dias", "Recebido em 14/12", "Sem data", "Vence hoje".
export function situationLabel(row: Dates, today: string) {
    switch (situationOf(row, today)) {
        case "received":
            return `Recebido em ${formatDayMonth(row.receivedDate!)}`;
        case "undated":
            return "Sem data";
        case "overdue": {
            const days = daysBetween(row.expectedDate!, today);
            return `Atrasado há ${days} ${days === 1 ? "dia" : "dias"}`;
        }
        case "expected":
            return row.expectedDate === today ? "Vence hoje" : "Previsto";
    }
}

type PaymentMethod = "pix" | "split" | "card";

// Quanto o cliente vai pagar de fato pela forma escolhida (Pix à vista tem 10% de desconto).
export function agreedTotal(total: number, method: PaymentMethod | null) {
    return method === "pix" ? pixTotal(total) : total;
}

export type SuggestedReceivable = { description: string; amount: number; date: string | null };

// Sugestão de recebimentos pela forma de pagamento. `approvedAt` é o dia da aprovação; `liveAt`, se o site já está
// no ar, é a data do saldo da entrega (senão ele fica sem data e ganha a data quando o site for marcado no ar).
export function suggestReceivables(input: {
    total: number;
    method: PaymentMethod | null;
    installments: number | null;
    approvedAt: string;
    liveAt?: string | null;
}): SuggestedReceivable[] {
    const { total, method, approvedAt, liveAt = null } = input;
    switch (method) {
        case "pix":
            return [{ description: "Pagamento à vista no Pix", amount: pixTotal(total), date: approvedAt }];
        case "split": {
            const [entry, rest] = splitPayment(total);
            return [
                { description: "Entrada (50%)", amount: entry, date: approvedAt },
                { description: "Saldo (50%)", amount: rest, date: liveAt },
            ];
        }
        case "card": {
            const count = input.installments ?? 1;
            const each = installmentAmount(total, count);
            return Array.from({ length: count }, (_, index) => ({
                description: `Parcela ${index + 1}/${count}`,
                // A última fecha a conta: a soma das parcelas é sempre o total.
                amount: index === count - 1 ? total - each * (count - 1) : each,
                date: addDays(approvedAt, 30 * (index + 1)),
            }));
        }
        default:
            return [{ description: "Pagamento do projeto", amount: total, date: null }];
    }
}

// Recebido e o que ainda falta. Diferença que você abriu mão ("Não vou receber") não conta como falta.
export function receivedSummary(rows: { expectedAmount: number; receivedAmount: number | null; receivedDate: string | null }[]) {
    let received = 0;
    let missing = 0;
    for (const row of rows) {
        if (row.receivedDate === null) missing += row.expectedAmount;
        else received += row.receivedAmount ?? 0;
    }
    return { received, missing, total: received + missing };
}

export function remainderDescription(description: string) {
    const suffix = " (restante)";
    if (description.endsWith(suffix)) return description;
    return description.slice(0, 100 - suffix.length) + suffix;
}

// A que o pagamento se refere, para caber na frase das mensagens.
type Charge = { description: string; amount: number; date: string; isPlan: boolean; isProject: boolean };

export function dueTodayMessage(name: string, charge: Charge) {
    const what = charge.isPlan
        ? "a mensalidade do seu site"
        : charge.isProject
          ? `o pagamento do projeto do seu site (${charge.description})`
          : `o pagamento referente a ${charge.description}`;
    return `Oi, ${name}! Tudo bem? Passando para lembrar que ${what}, de ${formatBRL(charge.amount)}, vence hoje (${formatDayMonth(charge.date)}). Qualquer dúvida, estou à disposição!`;
}

export function overdueMessage(name: string, charge: Charge) {
    const what = charge.isPlan
        ? "à mensalidade do site"
        : charge.isProject
          ? `ao projeto do site (${charge.description})`
          : `a ${charge.description}`;
    return `Oi, ${name}! Tudo bem? Notei que o pagamento de ${formatBRL(charge.amount)} referente ${what}, com vencimento em ${formatDayMonth(charge.date)}, ainda está em aberto. Consegue verificar para mim? Se já pagou, pode desconsiderar e me mandar o comprovante. Obrigado!`;
}
