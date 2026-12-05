"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

type Toast = { id: number; message: string; undo?: () => void | Promise<void> };
type ShowToast = (message: string, undo?: Toast["undo"]) => void;

const ToastContext = createContext<ShowToast>(() => {});

export function useToast() {
    return useContext(ToastContext);
}

const VISIBLE_MS = 8000;

// Aviso curto no rodapé, com "Desfazer" opcional. Mora no layout para sobreviver quando a linha que o gerou some
// da tela (ex.: cortesia marcada como avisada).
export function ToastProvider({ children }: { children: ReactNode }) {
    const [toast, setToast] = useState<Toast | null>(null);
    const show = useCallback<ShowToast>((message, undo) => setToast({ id: Date.now(), message, undo }), []);

    useEffect(() => {
        if (!toast) return;
        const timer = setTimeout(() => setToast(null), VISIBLE_MS);
        return () => clearTimeout(timer);
    }, [toast]);

    return (
        <ToastContext value={show}>
            {children}
            <div role="status" className="pointer-events-none fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 flex justify-center">
                {toast && (
                    <div className="pointer-events-auto flex items-center gap-4 rounded-2xl border border-white/10 bg-admin-sidebar/95 px-4 py-3 text-sm text-admin-text shadow-2xl backdrop-blur-xl">
                        <span>{toast.message}</span>
                        {toast.undo && (
                            <button
                                type="button"
                                onClick={() => {
                                    const undo = toast.undo;
                                    setToast(null);
                                    void undo?.();
                                }}
                                className="shrink-0 cursor-pointer font-medium text-dourado hover:underline"
                            >
                                Desfazer
                            </button>
                        )}
                    </div>
                )}
            </div>
        </ToastContext>
    );
}
