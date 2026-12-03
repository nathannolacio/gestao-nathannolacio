// Base comum das Server Actions do Financeiro: formato do retorno, erro de regra e telas a atualizar.
import { revalidatePath } from "next/cache";
import * as z from "zod";

// Regra de negócio que não passou: aborta a transação (rollback) e vira mensagem na tela.
export class FinanceError extends Error {}

export type ActionResult =
    | { ok: true }
    | { ok: false; fieldErrors: Record<string, string[] | undefined>; formError: string | null };

export function invalid(error: z.ZodError): ActionResult {
    return { ok: false, fieldErrors: z.flattenError(error).fieldErrors, formError: null };
}

// Executa a gravação e atualiza tudo que mostra dinheiro: Financeiro, Hoje e as fichas envolvidas.
export async function runFinance(
    work: () => Promise<{ proposalId?: string | null; clientId?: string | null } | void>,
): Promise<ActionResult> {
    let changed;
    try {
        changed = await work();
    } catch (error) {
        if (error instanceof FinanceError) return { ok: false, fieldErrors: {}, formError: error.message };
        throw error;
    }
    revalidatePath("/financeiro", "layout");
    revalidatePath("/hoje");
    if (changed?.clientId) revalidatePath(`/clientes/${changed.clientId}`);
    if (changed?.proposalId) {
        revalidatePath("/propostas");
        revalidatePath(`/propostas/${changed.proposalId}`);
    }
    return { ok: true };
}
