"use client";

import { useState } from "react";
import { formatCentsAsReais } from "@/lib/money";
import { EditIcon } from "../../../_components/icons";
import { Modal, ModalFooter } from "../../../_components/modal";
import { buttonPrimary, buttonSecondary } from "../../../_components/page-header";
import { useAction } from "../../../_components/use-action";
import { Field, inputClass } from "../../../propostas/_components/proposal-form";
import { createReceivable, deleteReceivable, updateReceivable } from "../actions";
import type { OpenReceivable } from "./receive-button";

// Editar ou apagar um recebimento em aberto (inclusive uma mensalidade só daquele mês).
export function EditReceivableButton({ row, subtitle }: { row: OpenReceivable; subtitle: string }) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                aria-label={`Editar ${row.description}`}
                title="Editar"
                className="cursor-pointer rounded-full p-2 text-admin-muted transition-colors duration-150 hover:bg-white/[0.06] hover:text-admin-text"
            >
                <EditIcon className="size-4" />
            </button>
            {open && <ReceivableModal row={row} subtitle={subtitle} onClose={() => setOpen(false)} />}
        </>
    );
}

// Recebimento avulso: dinheiro de um cliente que não vem de proposta nem de plano.
export function NewReceivableButton({ clients }: { clients: { id: string; name: string }[] }) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button type="button" onClick={() => setOpen(true)} className={`cursor-pointer ${buttonSecondary}`}>
                + Avulso
            </button>
            {open && (
                <ReceivableModal
                    clients={clients}
                    subtitle="Para o que não veio de proposta nem de plano"
                    onClose={() => setOpen(false)}
                />
            )}
        </>
    );
}

function ReceivableModal({
    row,
    clients,
    subtitle,
    onClose,
}: {
    row?: OpenReceivable;
    clients?: { id: string; name: string }[];
    subtitle: string;
    onClose: () => void;
}) {
    const [clientId, setClientId] = useState("");
    const [description, setDescription] = useState(row?.description ?? "");
    const [amount, setAmount] = useState(row ? formatCentsAsReais(row.amount) : "");
    const [date, setDate] = useState(row?.date ?? "");
    const { run, pending, fieldErrors, formError } = useAction();

    return (
        <Modal title={row ? "Editar recebimento" : "Novo recebimento"} subtitle={subtitle} onClose={onClose}>
            <form
                noValidate
                className="space-y-5"
                onSubmit={(event) => {
                    event.preventDefault();
                    const values = { description, amount, date };
                    void run(
                        () => (row ? updateReceivable({ id: row.id, ...values }) : createReceivable({ clientId, ...values })),
                        onClose,
                    );
                }}
            >
                {clients && (
                    <Field label="Cliente" htmlFor="receivable-client" errors={fieldErrors.clientId}>
                        <select
                            id="receivable-client"
                            value={clientId}
                            onChange={(event) => setClientId(event.target.value)}
                            className={inputClass}
                        >
                            <option value="">Escolha o cliente</option>
                            {clients.map((client) => (
                                <option key={client.id} value={client.id}>
                                    {client.name}
                                </option>
                            ))}
                        </select>
                    </Field>
                )}
                <Field label="Descrição" htmlFor="receivable-description" errors={fieldErrors.description}>
                    <input
                        id="receivable-description"
                        value={description}
                        maxLength={100}
                        onChange={(event) => setDescription(event.target.value)}
                        className={inputClass}
                    />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Valor" htmlFor="receivable-amount" errors={fieldErrors.amount}>
                        <input
                            id="receivable-amount"
                            inputMode="decimal"
                            autoComplete="off"
                            placeholder="0,00"
                            value={amount}
                            onChange={(event) => setAmount(event.target.value)}
                            className={inputClass}
                        />
                    </Field>
                    <Field label="Data prevista" htmlFor="receivable-date" hint="Em branco = sem data" errors={fieldErrors.date}>
                        <input
                            id="receivable-date"
                            type="date"
                            value={date}
                            onChange={(event) => setDate(event.target.value)}
                            className={inputClass}
                        />
                    </Field>
                </div>
                <ModalFooter error={formError}>
                    {row && (
                        <button
                            type="button"
                            disabled={pending}
                            onClick={() => {
                                if (window.confirm(`Apagar "${row.description}"?`)) {
                                    void run(() => deleteReceivable({ id: row.id }), onClose);
                                }
                            }}
                            className="mr-auto cursor-pointer px-2 py-2 text-sm text-rose-300 hover:underline disabled:opacity-60"
                        >
                            Apagar
                        </button>
                    )}
                    <button type="button" onClick={onClose} className={`cursor-pointer ${buttonSecondary}`}>
                        Cancelar
                    </button>
                    <button type="submit" disabled={pending} className={`cursor-pointer disabled:opacity-60 ${buttonPrimary}`}>
                        {pending ? "Salvando..." : "Salvar"}
                    </button>
                </ModalFooter>
            </form>
        </Modal>
    );
}
