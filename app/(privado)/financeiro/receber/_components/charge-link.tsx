"use client";

import { whatsappUrl } from "@/lib/leads";
import { useAction } from "../../../_components/use-action";
import { markCharged } from "../actions";
import { smallSecondary } from "./styles";

// Abre o WhatsApp com a mensagem pronta (dá para editar antes de enviar; nada é enviado sozinho).
// Em atraso o botão é "Cobrar" e guarda o dia da cobrança; no dia do vencimento é só "Mensagem".
export function ChargeLink({
    id,
    phone,
    message,
    overdue,
}: {
    id: string;
    phone: string;
    message: string;
    overdue: boolean;
}) {
    const { run } = useAction();
    return (
        <a
            href={whatsappUrl(phone, message)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
                if (overdue) void run(() => markCharged({ id }));
            }}
            className={smallSecondary}
        >
            {overdue ? "Cobrar" : "Mensagem"}
        </a>
    );
}
