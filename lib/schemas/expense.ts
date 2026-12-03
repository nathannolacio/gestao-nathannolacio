import * as z from "zod";
import { isoDateSchema } from "../dates.ts";
import { expenseCategories, expenseFrequencies, expenseScopes, MAX_OCCURRENCES } from "../expenses.ts";
import { emptyToUndefined } from "./discount.ts";
import { positiveCentsSchema } from "./receivable.ts";

const expenseFields = {
    amount: positiveCentsSchema,
    description: z
        .string()
        .trim()
        .min(2, { error: "Escreva uma descrição." })
        .max(100, { error: "Use até 100 caracteres." }),
    category: z.enum(expenseCategories, { error: "Escolha uma categoria." }),
    date: isoDateSchema,
};

// Ausente = não repete. `occurrences` vazio = nunca termina.
const repeat = z
    .object({
        frequency: z.enum(expenseFrequencies),
        occurrences: z
            .preprocess(
                emptyToUndefined,
                z.coerce
                    .number({ error: "Informe quantas vezes." })
                    .int({ error: "Use um número inteiro." })
                    .min(2, { error: "Use pelo menos 2 vezes." })
                    .max(MAX_OCCURRENCES, { error: `Use até ${MAX_OCCURRENCES} vezes.` })
                    .optional(),
            )
            .transform((value) => value ?? null),
    })
    .optional();

export const createExpenseSchema = z.object({ ...expenseFields, repeat });

// Despesa que repete exige `scope` (conferido na action, que sabe se a linha repete).
export const updateExpenseSchema = z.object({
    id: z.uuid(),
    ...expenseFields,
    repeat,
    scope: z.enum(expenseScopes).optional(),
});

export const deleteExpenseSchema = z.object({ id: z.uuid(), scope: z.enum(expenseScopes).optional() });

// Página "Despesas que repetem": a edição parte da próxima ocorrência, que pode ainda não existir como linha.
export const updateSeriesSchema = z.object({
    id: z.uuid(),
    ...expenseFields,
    scope: z.enum(["following", "all"]),
});

export const seriesIdSchema = z.object({ id: z.uuid() });
