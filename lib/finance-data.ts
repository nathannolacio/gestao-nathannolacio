// Leituras do Financeiro usadas em mais de uma tela.
import { db } from "@/db";
import { isPaid } from "@/lib/expenses";
import { currentPrice, greetingName, planStatus, type PlanStatus } from "@/lib/plans";
import { dueTodayMessage, overdueMessage } from "@/lib/receivables";

// Tudo que ainda vai entrar, do vencimento mais antigo para o mais novo (sem data no fim). Proposta apagada não
// deixa previsão para trás; o que já foi recebido dela continua contando nos recebidos.
export async function getOpenReceivables() {
    const rows = await db.query.receivables.findMany({
        where: { receivedDate: { isNull: true } },
        with: {
            client: { columns: { id: true, name: true, type: true, legalRepName: true, phoneNumber: true, deletedAt: true } },
            proposal: { columns: { deletedAt: true, title: true, liveAt: true } },
        },
        orderBy: { expectedDate: "asc", createdAt: "asc" },
    });
    return rows.filter((row) => row.client.deletedAt === null && !row.proposal?.deletedAt);
}

export type OpenReceivableRow = Awaited<ReturnType<typeof getOpenReceivables>>[number];

// Ficha que explica o recebimento: a proposta ou, em mensalidade e avulso, o cliente.
export function receivableHref(row: { proposalId: string | null; clientId: string }) {
    return row.proposalId ? `/propostas/${row.proposalId}` : `/clientes/${row.clientId}`;
}

// Mensagem de WhatsApp: cobrança se já venceu, lembrete se vence hoje.
export function chargeMessage(row: OpenReceivableRow & { expectedDate: string }, today: string) {
    const charge = {
        description: row.description,
        amount: row.expectedAmount,
        date: row.expectedDate,
        isPlan: row.planId !== null,
        isProject: row.proposalId !== null,
    };
    const name = greetingName(row.client);
    return row.expectedDate < today ? overdueMessage(name, charge) : dueTodayMessage(name, charge);
}

// Regras de despesas que repetem, com as ocorrências já criadas e quanto delas já foi pago.
export async function getExpenseSeries(today: string) {
    const rows = await db.query.expenseSeries.findMany({
        with: { expenses: { columns: { occurrence: true, date: true, amount: true } } },
        orderBy: { createdAt: "asc" },
    });
    return rows.map((series) => ({
        ...series,
        paidTotal: series.expenses.reduce((sum, row) => sum + (isPaid(row.date, today) ? row.amount : 0), 0),
    }));
}

// Tudo que o Resumo e as Metas somam. São poucas linhas (um negócio de uma pessoa), então a conta é feita em
// lib/summary.ts e não em SQL.
export async function getMoneyRows() {
    const [received, open, expenses] = await Promise.all([
        db.query.receivables.findMany({
            where: { receivedDate: { isNotNull: true } },
            columns: { receivedDate: true, receivedAmount: true, planId: true },
        }),
        getOpenReceivables(),
        db.query.expenses.findMany({ columns: { date: true, amount: true } }),
    ]);
    return {
        received: received.map((row) => ({
            receivedDate: row.receivedDate!,
            receivedAmount: row.receivedAmount ?? 0,
            isPlan: row.planId !== null,
        })),
        open,
        expenses,
    };
}

// Receita recorrente: planos não cancelados, separando o que ainda está em cortesia.
export async function getRecurring(today: string) {
    const rows = await db.query.plans.findMany();
    const sumOf = (status: PlanStatus) =>
        rows.reduce((sum, plan) => sum + (planStatus(plan, today) === status ? currentPrice(plan, today) : 0), 0);
    const courtesy = sumOf("courtesy");
    return {
        total: sumOf("active") + courtesy,
        courtesy,
        plans: rows.filter((plan) => planStatus(plan, today) !== "cancelled").length,
    };
}
