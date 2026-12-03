"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

// Janela padrão do sistema. Feita com <dialog> + showModal(), como a busca e a gaveta do celular: o navegador cuida
// de Esc, foco preso e fundo inerte. Quem usa renderiza só quando está aberta ({open && <Modal ...>}), assim o
// formulário de dentro sempre começa com os valores atuais.
export function Modal({
    title,
    subtitle,
    onClose,
    wide = false,
    children,
}: {
    title: ReactNode;
    subtitle?: ReactNode;
    onClose: () => void;
    // Para janelas com várias colunas (ex.: planejar recebimentos).
    wide?: boolean;
    children: ReactNode;
}) {
    const ref = useRef<HTMLDialogElement>(null);
    const titleId = useId();

    useEffect(() => {
        const dialog = ref.current;
        if (dialog && !dialog.open) dialog.showModal();
        return () => dialog?.close();
    }, []);

    return (
        <dialog
            ref={ref}
            aria-labelledby={titleId}
            onCancel={(event) => {
                event.preventDefault();
                onClose();
            }}
            onMouseDown={(event) => event.target === event.currentTarget && onClose()}
            className={`m-auto max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-admin-sidebar/95 p-0 text-left text-admin-text shadow-2xl backdrop-blur-xl backdrop:bg-black/60 backdrop:backdrop-blur-sm ${
                wide ? "w-[min(44rem,calc(100vw-2rem))]" : "w-[min(28rem,calc(100vw-2rem))]"
            }`}
        >
            <div className="p-5 sm:p-7">
                <h2 id={titleId} className="font-display text-xl font-semibold">
                    {title}
                </h2>
                {subtitle && <p className="mt-1 text-sm text-admin-muted wrap-break-word">{subtitle}</p>}
                <div className="mt-5">{children}</div>
            </div>
        </dialog>
    );
}

// Rodapé das janelas: erro geral e botões alinhados à direita.
export function ModalFooter({ error, children }: { error?: string | null; children: ReactNode }) {
    return (
        <div className="pt-1">
            {error && (
                <p role="alert" className="mb-3 text-sm text-red-300">
                    {error}
                </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">{children}</div>
        </div>
    );
}
