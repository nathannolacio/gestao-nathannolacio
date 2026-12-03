// Leituras do Financeiro usadas em mais de uma tela.
import { db } from "@/db";
import { isPaid } from "@/lib/expenses";
import { greetingName } from "@/lib/plans";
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
