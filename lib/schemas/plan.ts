import * as z from "zod";
import { isoDateSchema } from "../dates.ts";
import { todayInSaoPaulo } from "../leads.ts";
import { parseReaisToCents } from "../money.ts";
import { cancelReasons } from "../plans.ts";

// Data que já aconteceu (hoje ou antes). "Hoje" é o dia em São Paulo, não o do servidor (UTC).
export const pastDateSchema = isoDateSchema.refine((date) => date <= todayInSaoPaulo(), {
    error: "A data não pode ser no futuro.",
});

// Texto em reais → centavos. Aceita zero (plano de cortesia permanente).
const planValueSchema = z.string().transform((text, ctx) => {
    const cents = parseReaisToCents(text);
    if (cents === null || cents > 100_000_000) {
        ctx.addIssue({ code: "custom", message: "Valor inválido. Use, por exemplo, 69,00." });
        return z.NEVER;
    }
    return cents;
});

export const proposalLiveSchema = z.object({ proposalId: z.uuid(), liveAt: pastDateSchema });
export const proposalIdSchema = z.object({ proposalId: z.uuid() });
export const planIdSchema = z.object({ planId: z.uuid() });

// Plano de uma proposta (a data "no ar" vem do banco) ou avulso, direto na ficha do cliente.
export const createPlanSchema = z.discriminatedUnion("origin", [
    z.object({ origin: z.literal("proposal"), proposalId: z.uuid(), value: planValueSchema }),
    z.object({ origin: z.literal("client"), clientId: z.uuid(), value: planValueSchema, liveAt: pastDateSchema }),
]);

export const updatePlanSchema = z.object({
    planId: z.uuid(),
    value: planValueSchema,
    from: isoDateSchema,
    dueDay: z.coerce
        .number({ error: "Dia inválido." })
        .int({ error: "Dia inválido." })
        .min(1, { error: "Use um dia de 1 a 31." })
        .max(31, { error: "Use um dia de 1 a 31." }),
});

export const cancelPlanSchema = z
    .object({
        planId: z.uuid(),
        cancelledAt: isoDateSchema,
        reason: z.enum(cancelReasons, { error: "Escolha o motivo." }),
        note: z.string().trim().max(200, { error: "Use até 200 caracteres." }).optional(),
    })
    .refine((data) => data.reason !== "other" || Boolean(data.note), {
        error: "Escreva o motivo.",
        path: ["note"],
    });
