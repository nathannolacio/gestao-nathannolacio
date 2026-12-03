"use client";

import { whatsappUrl } from "@/lib/leads";
import { useToast } from "../../_components/toast";
import { useAction } from "../../_components/use-action";
import { markCourtesyNotified, undoCourtesyNotified } from "../../financeiro/planos/actions";

const rowButton =
    "cursor-pointer rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-sm text-admin-text " +
    "transition-colors duration-150 hover:border-dourado/60 disabled:opacity-60";

// Botões da linha "Cortesias terminando": a mensagem abre pronta no WhatsApp (dá para editar antes de enviar) e
// "Avisado" guarda a data e tira a linha do Hoje.
export function CourtesyButtons({
    planId,
    clientName,
    phone,
    message,
}: {
    planId: string;
    clientName: string;
    phone: string;
    message: string;
}) {
    const { run, pending, formError } = useAction();
    const toast = useToast();

    return (
        <div className="flex flex-wrap items-center gap-2">
            <a href={whatsappUrl(phone, message)} target="_blank" rel="noopener noreferrer" className={rowButton}>
                WhatsApp
            </a>
            <button
                type="button"
                disabled={pending}
                className={rowButton}
                onClick={() =>
                    void run(
                        () => markCourtesyNotified({ planId }),
                        () =>
                            toast(`Aviso para ${clientName} registrado. A linha saiu do Hoje.`, async () => {
                                await undoCourtesyNotified({ planId });
                            }),
                    )
                }
            >
                Avisado
            </button>
            {formError && (
                <span role="alert" className="text-sm text-red-300">
                    {formError}
                </span>
            )}
        </div>
    );
}
