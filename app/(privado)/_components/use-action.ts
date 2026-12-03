"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export type FieldErrors = Record<string, string[] | undefined>;
type Result = { ok: true } | { ok: false; fieldErrors?: FieldErrors; formError: string | null };

// Envio de uma Server Action a partir de uma janela ou botão: controla "enviando", os erros e atualiza a tela no sucesso.
export function useAction() {
    const router = useRouter();
    const [pending, setPending] = useState(false);
    const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
    const [formError, setFormError] = useState<string | null>(null);

    async function run(action: () => Promise<Result>, onSuccess?: () => void) {
        setPending(true);
        setFieldErrors({});
        setFormError(null);
        try {
            const result = await action();
            if (result.ok) {
                onSuccess?.();
                router.refresh();
                return true;
            }
            setFieldErrors(result.fieldErrors ?? {});
            setFormError(result.formError ?? "Confira os campos marcados.");
        } catch {
            setFormError("Não foi possível salvar. Tente novamente.");
        } finally {
            setPending(false);
        }
        return false;
    }

    return { run, pending, fieldErrors, formError };
}
