"use client";

import { useState } from "react";
import { formatCentsAsReais, parseReaisToCents } from "@/lib/money";
import { formatBRL } from "@/lib/proposal-calc";
import { receiptMethodLabel, receiptMethods, remainderDescription, type ReceiptMethod } from "@/lib/receivables";
import { Modal, ModalFooter } from "../../../_components/modal";
import { buttonPrimary, buttonSecondary } from "../../../_components/page-header";
import { useToast } from "../../../_components/toast";
import { useAction } from "../../../_components/use-action";
import { Field, inputClass } from "../../../propostas/_components/proposal-form";
import { receive, undoReceive } from "../actions";
import { smallPrimary } from "./styles";

export type OpenReceivable = { id: string; description: string; amount: number; date: string | null };

type ReceiveProps = { row: OpenReceivable; subtitle: string; today: string };

export function ReceiveButton(props: ReceiveProps) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button type="button" onClick={() => setOpen(true)} className={smallPrimary}>
                Recebi
            </button>
            {open && <ReceiveModal {...props} onClose={() => setOpen(false)} />}
        </>
    );
}

const pillClass =
    "cursor-pointer rounded-lg border border-admin-line px-3 py-2 text-sm text-admin-muted transition-colors duration-150 " +
    "has-checked:border-dourado has-checked:text-admin-text has-focus-visible:outline-2 has-focus-visible:outline-dourado";

export function MethodPills({
    name,
    value,
    onChange,
}: {
    name: string;
    value: ReceiptMethod | null;
    onChange: (method: ReceiptMethod) => void;
}) {
    return (
        <div className="flex flex-wrap gap-2">
            {receiptMethods.map((method) => (
                <label key={method} className={pillClass}>
                    <input
                        type="radio"
                        name={name}
                        checked={value === method}
                        onChange={() => onChange(method)}
                        className="sr-only"
                    />
                    {receiptMethodLabel[method]}
                </label>
            ))}
        </div>
    );
}

function ReceiveModal({ row, subtitle, today, onClose }: ReceiveProps & { onClose: () => void }) {
    const [date, setDate] = useState(today);
    const [amount, setAmount] = useState(formatCentsAsReais(row.amount));
    const [method, setMethod] = useState<ReceiptMethod | null>(null);
    const [remainder, setRemainder] = useState<"later" | "waived" | null>(null);
    const { run, pending, fieldErrors, formError } = useAction();
    const toast = useToast();

    const cents = parseReaisToCents(amount);
    const difference = cents === null || cents === 0 ? 0 : row.amount - cents;

    return (
        <Modal title="Recebi" subtitle={`${subtitle} · ${formatBRL(row.amount)}`} onClose={onClose}>
            <form
                noValidate
                className="space-y-5"
                onSubmit={(event) => {
                    event.preventDefault();
                    void run(
                        () =>
                            receive({
                                id: row.id,
                                date,
                                amount,
                                method: method ?? undefined,
                                ...(difference > 0 && remainder && { remainder }),
                            }),
                        () => {
                            onClose();
                            toast(`${row.description} marcado como recebido.`, async () => {
                                await undoReceive({ id: row.id });
                            });
                        },
                    );
                }}
            >
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Caiu na conta em" htmlFor="receive-date" errors={fieldErrors.date}>
                        <input
                            id="receive-date"
                            type="date"
                            max={today}
                            value={date}
                            onChange={(event) => setDate(event.target.value)}
                            className={inputClass}
                        />
                    </Field>
                    <Field label="Valor que caiu" htmlFor="receive-amount" errors={fieldErrors.amount}>
                        <input
                            id="receive-amount"
                            inputMode="decimal"
                            autoComplete="off"
                            value={amount}
                            onChange={(event) => setAmount(event.target.value)}
                            className={inputClass}
                        />
                    </Field>
                </div>

                <fieldset>
                    <legend className="mb-1.5 text-sm">Como recebi</legend>
                    <MethodPills name="receive-method" value={method} onChange={setMethod} />
                    {fieldErrors.method && (
                        <p role="alert" className="mt-1.5 text-sm text-red-300">
                            {fieldErrors.method[0]}
                        </p>
                    )}
                </fieldset>

                {difference > 0 && (
                    <fieldset className="space-y-2">
                        <legend className="mb-1.5 text-sm">E a diferença de {formatBRL(difference)}?</legend>
                        <RemainderOption
                            checked={remainder === "later"}
                            onSelect={() => setRemainder("later")}
                            title="Ainda vou receber"
                            hint={`Cria "${remainderDescription(row.description)}" de ${formatBRL(difference)}, sem data`}
                        />
                        <RemainderOption
                            checked={remainder === "waived"}
                            onSelect={() => setRemainder("waived")}
                            title="Não vou receber"
                            hint={`Taxa, desconto ou acerto: fecha com ${formatBRL(cents!)}`}
                        />
                    </fieldset>
                )}

                <ModalFooter error={formError}>
                    <button type="button" onClick={onClose} className={`cursor-pointer ${buttonSecondary}`}>
                        Cancelar
                    </button>
                    <button type="submit" disabled={pending} className={`cursor-pointer disabled:opacity-60 ${buttonPrimary}`}>
                        {pending ? "Salvando..." : "Confirmar"}
                    </button>
                </ModalFooter>
            </form>
        </Modal>
    );
}

function RemainderOption({
    checked,
    onSelect,
    title,
    hint,
}: {
    checked: boolean;
    onSelect: () => void;
    title: string;
    hint: string;
}) {
    return (
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-admin-line px-3 py-2.5 transition-colors duration-150 has-checked:border-dourado">
            <input type="radio" name="remainder" checked={checked} onChange={onSelect} className="mt-1 accent-dourado" />
            <span className="min-w-0">
                <span className="block text-sm">{title}</span>
                <span className="block text-xs text-admin-muted wrap-break-word">{hint}</span>
            </span>
        </label>
    );
}

// Recebeu por engano: volta para previsto.
export function UndoReceiveButton({ id }: { id: string }) {
    const { run, pending, formError } = useAction();
    return (
        <>
            <button
                type="button"
                disabled={pending}
                onClick={() => void run(() => undoReceive({ id }))}
                className="cursor-pointer text-xs text-admin-muted underline-offset-2 hover:text-admin-text hover:underline disabled:opacity-60"
            >
                Desfazer
            </button>
            {formError && (
                <span role="alert" className="text-xs text-red-300">
                    {formError}
                </span>
            )}
        </>
    );
}
