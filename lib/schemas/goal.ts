import * as z from "zod";
import { monthSchema } from "../dates.ts";
import { parseHours } from "../goals.ts";
import { emptyToUndefined } from "./discount.ts";
import { positiveCentsSchema } from "./receivable.ts";

// Horas em texto ("7,5") → minutos, dentro de uma faixa.
function hoursSchema({ min, max, message }: { min: number; max: number; message: string }) {
    return z.string().transform((text, ctx) => {
        const minutes = parseHours(text);
        if (minutes === null || minutes < min * 60 || minutes > max * 60) {
            ctx.addIssue({ code: "custom", message });
            return z.NEVER;
        }
        return minutes;
    });
}

function wholeNumber(min: number, max: number) {
    const error = `Use um número inteiro de ${min} a ${max}.`;
    return z.preprocess(emptyToUndefined, z.coerce.number({ error }).int({ error }).min(min, { error }).max(max, { error }));
}

// `month` é o mês que a janela mostrava: se virou o mês com ela aberta, a action recusa.
export const goalSchema = z.object({
    month: monthSchema,
    projects: wholeNumber(1, 99),
    // Vazio = sem meta de valor.
    value: z.preprocess(emptyToUndefined, positiveCentsSchema.optional()).transform((value) => value ?? null),
});

export const capacitySchema = z.object({
    weeklyHours: hoursSchema({ min: 1, max: 100, message: "Use de 1 a 100 horas." }),
    paidPercent: wholeNumber(1, 100),
    projectHours: hoursSchema({ min: 0.5, max: 500, message: "Use de 0,5 a 500 horas." }),
    planHours: hoursSchema({ min: 0, max: 100, message: "Use de 0 a 100 horas." }),
});

export const longTermGoalSchema = z.object({ value: positiveCentsSchema });
