// Regras do plano mensal (hospedagem e manutenção). Só funções puras: a tela usa para a prévia e o servidor usa
// para gravar, então as duas contam sempre a mesma história.
import { addMonths, dateInMonth, dayOf, formatDayMonth, monthOf } from "./dates.ts";
import { addDays, daysBetween } from "./leads.ts";
import { formatBRL } from "./proposal-calc.ts";

// Valor sugerido para plano novo (Plano Site). Centavos.
export const DEFAULT_PLAN_VALUE = 6900;
// Mensalidades ficam criadas até o fim do 3º mês seguinte ao de hoje.
export const MONTHS_AHEAD = 3;
// O aviso de fim de cortesia aparece no Hoje quando faltam até 10 dias para a 1ª mensalidade.
export const COURTESY_NOTICE_DAYS = 10;

// Preço com data de início. A lista é ordenada; o primeiro preço vale desde sempre.
export type PlanPrice = { from: string; value: number };

export type PlanStatus = "courtesy" | "active" | "cancelled";
export const planStatusLabel: Record<PlanStatus, string> = {
    courtesy: "Cortesia",
    active: "Ativo",
    cancelled: "Cancelado",
};

export const cancelReasons = ["declined", "cancelled", "other"] as const;
export type CancelReason = (typeof cancelReasons)[number];
export const cancelReasonLabel: Record<CancelReason, string> = {
    declined: "Recusou o plano depois da cortesia",
    cancelled: "Cancelou",
    other: "Outro",
};

// A cortesia vai até o mesmo dia do mês seguinte (31/1 → 28/2).
export function courtesyEnd(liveAt: string) {
    return dateInMonth(addMonths(monthOf(liveAt), 1), dayOf(liveAt));
}

// Datas que nascem da data "no ar". A 1ª mensalidade vence no dia seguinte ao fim da cortesia e define o dia
// de vencimento das próximas.
export function planDates(liveAt: string) {
    const endsAt = courtesyEnd(liveAt);
    const billingStartsAt = addDays(endsAt, 1);
    return { courtesyEndsAt: endsAt, billingStartsAt, dueDay: dayOf(billingStartsAt) };
}

export function planStatus(plan: { billingStartsAt: string; cancelledAt: string | null }, today: string): PlanStatus {
    if (plan.cancelledAt !== null) return "cancelled";
    return today < plan.billingStartsAt ? "courtesy" : "active";
}

// Preço que vale em uma data.
export function priceOn(prices: PlanPrice[], date: string) {
    let value = prices[0]?.value ?? 0;
    for (const price of prices.slice(1)) if (price.from <= date) value = price.value;
    return value;
}

// Preço novo a partir de `from`: substitui o que estava marcado dali para a frente.
export function withPrice(prices: PlanPrice[], change: PlanPrice): PlanPrice[] {
    const kept = prices.filter((price, index) => index === 0 || price.from < change.from);
    if (priceOn(kept, change.from) === change.value) return kept;
    return [...kept, change];
}

// Preço da próxima cobrança: em cortesia, o da 1ª mensalidade; depois, o de hoje.
export function currentPrice(plan: { prices: PlanPrice[]; billingStartsAt: string }, today: string) {
    return priceOn(plan.prices, today < plan.billingStartsAt ? plan.billingStartsAt : today);
}

export type PlannedDue = { month: string; date: string; value: number };

// Mensalidades do plano por mês, de `afterMonth` (exclusive) até o horizonte. Preço zero não gera cobrança.
export function plannedDues(
    plan: { billingStartsAt: string; dueDay: number; prices: PlanPrice[] },
    today: string,
    afterMonth: string | null = null,
): PlannedDue[] {
    const first = monthOf(plan.billingStartsAt);
    const last = addMonths(monthOf(today), MONTHS_AHEAD);
    let month = afterMonth !== null && afterMonth >= first ? addMonths(afterMonth, 1) : first;

    const dues: PlannedDue[] = [];
    for (; month <= last; month = addMonths(month, 1)) {
        const wanted = dateInMonth(month, plan.dueDay);
        const date = wanted < plan.billingStartsAt ? plan.billingStartsAt : wanted;
        const value = priceOn(plan.prices, date);
        if (value > 0) dues.push({ month, date, value });
    }
    return dues;
}

export type OpenDue = { date: string; value: number };

// Edição do plano sobre as mensalidades ainda não recebidas:
// - o valor novo vale para as que vencem a partir de `from`;
// - o dia novo move as que ainda vão vencer. Se o dia novo cair antes de hoje (ou dentro da cortesia), aquela
//   fica como está e a mudança começa na seguinte.
export function editOpenDue<T extends OpenDue>(
    due: T,
    change: { value: number; from: string; dueDay: number | null },
    limits: { today: string; billingStartsAt: string },
): T {
    const value = due.date >= change.from ? change.value : due.value;
    let date = due.date;
    if (change.dueDay !== null && due.date >= limits.today) {
        const moved = dateInMonth(monthOf(due.date), change.dueDay);
        if (moved >= limits.today && moved >= limits.billingStartsAt) date = moved;
    }
    return { ...due, value, date };
}

// Faltam 10 dias ou menos para a 1ª mensalidade, o cliente ainda não foi avisado e vai haver cobrança.
export function needsCourtesyNotice(
    plan: {
        billingStartsAt: string;
        cancelledAt: string | null;
        courtesyNoticeAt: string | null;
        prices: PlanPrice[];
    },
    today: string,
) {
    return (
        planStatus(plan, today) === "courtesy" &&
        plan.courtesyNoticeAt === null &&
        currentPrice(plan, today) > 0 &&
        daysBetween(today, plan.billingStartsAt) <= COURTESY_NOTICE_DAYS
    );
}

// Nome usado nas mensagens: pessoa física pelo primeiro nome; empresa, pelo responsável ou pelo nome dela.
export function greetingName(client: { type: "PF" | "PJ"; name: string; legalRepName?: string | null }) {
    if (client.type === "PF") return client.name.trim().split(/\s+/)[0];
    const rep = client.legalRepName?.trim();
    return rep ? rep.split(/\s+/)[0] : client.name;
}

export function courtesyMessage(name: string, plan: { billingStartsAt: string; value: number }) {
    const ends = formatDayMonth(addDays(plan.billingStartsAt, -1));
    return (
        `Oi, ${name}! Tudo bem? Passando para lembrar que a cortesia de hospedagem e manutenção do seu site termina em ${ends}. ` +
        `A partir de ${formatDayMonth(plan.billingStartsAt)}, o Plano Site fica em ${formatBRL(plan.value)}/mês, com até 4 alterações por mês e o site sempre no ar. ` +
        `Se preferir não continuar, me avise até ${ends} que eu te envio os arquivos do site. Qualquer dúvida, estou à disposição!`
    );
}
