"use server";

import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/db";
import { clients, proposals, receivables } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { FinanceError, invalid, runFinance } from "@/lib/finance-action";
import { todayInSaoPaulo } from "@/lib/leads";
import { remainderDescription } from "@/lib/receivables";
import {
    createReceivableSchema,
    planReceivablesSchema,
    receivableIdSchema,
    receiveSchema,
    updateReceivableSchema,
} from "@/lib/schemas/receivable";

const NOT_OPEN = "Este recebimento não está mais em aberto. Atualize a tela.";

// Planejar / editar os recebimentos de uma proposta aprovada. A lista enviada substitui a prevista: o que não veio é
// apagado. Recebidos não entram na conta nem são tocados.
export async function saveProposalReceivables(input: unknown) {
    await requireUser();
    const result = planReceivablesSchema.safeParse(input);
    if (!result.success) return invalid(result.error);
    const { proposalId, rows } = result.data;

    return runFinance(() =>
        db.transaction(async (tx) => {
            const [proposal] = await tx
                .select({ clientId: proposals.clientId })
                .from(proposals)
                .where(and(eq(proposals.id, proposalId), eq(proposals.status, "approved"), isNull(proposals.deletedAt)))
                .for("update");
            if (!proposal) throw new FinanceError("Só uma proposta aprovada tem recebimentos.");

            const open = await tx
                .select({ id: receivables.id })
                .from(receivables)
                .where(and(eq(receivables.proposalId, proposalId), isNull(receivables.receivedDate)))
                .for("update");
            const openIds = new Set(open.map((row) => row.id));
            const keptIds = rows.flatMap((row) => row.id ?? []);
            // Um id que não está mais em aberto foi recebido ou apagado em outra aba (ou é de outra proposta).
            if (keptIds.some((id) => !openIds.has(id)) || new Set(keptIds).size !== keptIds.length) {
                throw new FinanceError("Os recebimentos mudaram desde que a janela abriu. Feche e abra de novo.");
            }

            const removed = [...openIds].filter((id) => !keptIds.includes(id));
            if (removed.length > 0) await tx.delete(receivables).where(inArray(receivables.id, removed));

            for (const row of rows) {
                const values = {
                    description: row.description,
                    expectedAmount: row.amount,
                    expectedDate: row.date,
                    ...(row.received && {
                        receivedAmount: row.amount,
                        receivedDate: row.received.date,
                        method: row.received.method,
                    }),
                };
                if (row.id) await tx.update(receivables).set(values).where(eq(receivables.id, row.id));
                else await tx.insert(receivables).values({ ...values, proposalId, clientId: proposal.clientId });
            }
            return { proposalId, clientId: proposal.clientId };
        }),
    );
}

// "Recebi": guarda data, valor e forma. Se caiu menos, cria o restante (sem data) ou encerra pelo valor recebido.
export async function receive(input: unknown) {
    await requireUser();
    const result = receiveSchema.safeParse(input);
    if (!result.success) return invalid(result.error);
    const { id, date, amount, method, remainder } = result.data;

    return runFinance(() =>
        db.transaction(async (tx) => {
            const [row] = await tx
                .select()
                .from(receivables)
                .where(and(eq(receivables.id, id), isNull(receivables.receivedDate)))
                .for("update");
            if (!row) throw new FinanceError(NOT_OPEN);

            const difference = row.expectedAmount - amount;
            if (difference > 0 && !remainder) throw new FinanceError("Diga se ainda vai receber a diferença.");

            await tx
                .update(receivables)
                .set({ receivedDate: date, receivedAmount: amount, method })
                .where(eq(receivables.id, id));

            if (difference > 0 && remainder === "later") {
                await tx.insert(receivables).values({
                    clientId: row.clientId,
                    proposalId: row.proposalId,
                    planId: row.planId,
                    description: remainderDescription(row.description),
                    expectedAmount: difference,
                });
            }
            return row;
        }),
    );
}

// Volta para previsto (ou atrasado). Um "(restante)" criado por este recebimento não é apagado sozinho.
export async function undoReceive(input: unknown) {
    await requireUser();
    const result = receivableIdSchema.safeParse(input);
    if (!result.success) return invalid(result.error);

    return runFinance(async () => {
        const [row] = await db
            .update(receivables)
            .set({ receivedDate: null, receivedAmount: null, method: null })
            .where(and(eq(receivables.id, result.data.id), isNotNull(receivables.receivedDate)))
            .returning();
        if (!row) throw new FinanceError("Este recebimento já estava em aberto.");
        return row;
    });
}

// Cobrar abre o WhatsApp no navegador; aqui só fica registrado o dia da cobrança.
export async function markCharged(input: unknown) {
    await requireUser();
    const result = receivableIdSchema.safeParse(input);
    if (!result.success) return invalid(result.error);

    return runFinance(async () => {
        const [row] = await db
            .update(receivables)
            .set({ lastChargedAt: todayInSaoPaulo() })
            .where(and(eq(receivables.id, result.data.id), isNull(receivables.receivedDate)))
            .returning();
        if (!row) throw new FinanceError(NOT_OPEN);
        return row;
    });
}

export async function createReceivable(input: unknown) {
    await requireUser();
    const result = createReceivableSchema.safeParse(input);
    if (!result.success) return invalid(result.error);
    const { clientId, description, amount, date } = result.data;

    return runFinance(async () => {
        const [client] = await db
            .select({ id: clients.id })
            .from(clients)
            .where(and(eq(clients.id, clientId), isNull(clients.deletedAt)));
        if (!client) throw new FinanceError("Cliente não encontrado.");
        await db.insert(receivables).values({ clientId, description, expectedAmount: amount, expectedDate: date });
        return { clientId };
    });
}

export async function updateReceivable(input: unknown) {
    await requireUser();
    const result = updateReceivableSchema.safeParse(input);
    if (!result.success) return invalid(result.error);
    const { id, description, amount, date } = result.data;

    return runFinance(async () => {
        const [row] = await db
            .update(receivables)
            .set({ description, expectedAmount: amount, expectedDate: date })
            .where(and(eq(receivables.id, id), isNull(receivables.receivedDate)))
            .returning();
        if (!row) throw new FinanceError(NOT_OPEN);
        return row;
    });
}

export async function deleteReceivable(input: unknown) {
    await requireUser();
    const result = receivableIdSchema.safeParse(input);
    if (!result.success) return invalid(result.error);

    return runFinance(async () => {
        const [row] = await db
            .delete(receivables)
            .where(and(eq(receivables.id, result.data.id), isNull(receivables.receivedDate)))
            .returning();
        if (!row) throw new FinanceError(NOT_OPEN);
        return row;
    });
}
