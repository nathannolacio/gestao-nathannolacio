import * as z from "zod";
import { isoDateSchema } from "../dates.ts";
import { parseReaisToCents } from "../money.ts";
import { receiptMethods } from "../receivables.ts";
import { emptyToUndefined } from "./discount.ts";
import { pastDateSchema } from "./plan.ts";

// Texto em reais → centavos, sempre maior que zero.
export const positiveCentsSchema = z.string().transform((text, ctx) => {
    const cents = parseReaisToCents(text);
    if (cents === null || cents <= 0 || cents > 100_000_000) {
        ctx.addIssue({ code: "custom", message: "Informe um valor maior que zero, por exemplo 150,00." });
        return z.NEVER;
    }
    return cents;
});

const description = z
    .string()
    .trim()
    .min(2, { error: "Escreva uma descrição." })
    .max(100, { error: "Use até 100 caracteres." });

// Vazio = sem data (nulo no banco).
const optionalDate = z
    .preprocess(emptyToUndefined, isoDateSchema.optional())
    .transform((date) => date ?? null);

const method = z.enum(receiptMethods, { error: "Escolha como recebeu." });

export const receivableIdSchema = z.object({ id: z.uuid() });

export const updateReceivableSchema = z.object({
    id: z.uuid(),
    description,
    amount: positiveCentsSchema,
    date: optionalDate,
});

// Recebimento avulso: sem proposta e sem plano.
export const createReceivableSchema = z.object({
    clientId: z.uuid({ error: "Escolha o cliente." }),
    description,
    amount: positiveCentsSchema,
    date: optionalDate,
});

// Linhas previstas de uma proposta. As já recebidas não passam por aqui (só mudam depois de desfeitas).
export const planReceivablesSchema = z.object({
    proposalId: z.uuid(),
    rows: z
        .array(
            z.object({
                id: z.uuid().optional(),
                description,
                amount: positiveCentsSchema,
                date: optionalDate,
                // "Já recebi": a linha é salva como recebida pelo valor dela.
                received: z.object({ date: pastDateSchema, method }).optional(),
            }),
        )
        .max(40, { error: "Use até 40 linhas." }),
});

export const receiveSchema = z.object({
    id: z.uuid(),
    date: pastDateSchema,
    amount: positiveCentsSchema,
    method,
    // Só quando caiu menos que o previsto: criar o restante ou dar por encerrado.
    remainder: z.enum(["later", "waived"]).optional(),
});
