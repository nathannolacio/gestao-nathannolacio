"use client";

import { useState } from "react";
import { formatDayMonth } from "@/lib/dates";
import { formatCentsAsReais, parseReaisToCents } from "@/lib/money";
import { formatBRL } from "@/lib/proposal-calc";
import { receiptMethodLabel, receiptMethods, type ReceiptMethod } from "@/lib/receivables";
import { CloseIcon } from "../../../_components/icons";
import { Modal, ModalFooter } from "../../../_components/modal";
import { buttonPrimary, buttonSecondary } from "../../../_components/page-header";
import { useAction } from "../../../_components/use-action";
import { inputClass } from "../../../propostas/_components/proposal-form";
import { saveProposalReceivables } from "../actions";

type InitialRow = { id?: string; description: string; amount: number; date: string | null };
type ReceivedRow = { id: string; description: string; amount: number; date: string };

type Props = {
    proposalId: string;
    subtitle: string;
    // Nome do total comparado ("Total da proposta no Pix") e o valor combinado.
    totalLabel: string;
    total: number;
    initial: InitialRow[];
    received: ReceivedRow[];
    // Nada salvo ainda: as linhas são só a sugestão.
    isNew: boolean;
    live: boolean;
    today: string;
};

type Row = {
    key: number;
    id?: string;
    description: string;
    amount: string;
    date: string;
    received: boolean;
    method: ReceiptMethod;
};

export function PlanReceivablesButton(props: Props) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className={`cursor-pointer ${props.isNew ? buttonPrimary : buttonSecondary}`}
            >
                {props.isNew ? "Planejar recebimentos" : "Editar recebimentos"}
            </button>
            {open && <PlanReceivablesModal {...props} onClose={() => setOpen(false)} />}
        </>
    );
}

const rowInput = inputClass.replace("py-2.5", "py-2");

function PlanReceivablesModal({
    proposalId,
    subtitle,
    totalLabel,
    total,
    initial,
    received,
    isNew,
    live,
    today,
    onClose,
}: Props & { onClose: () => void }) {
    const [rows, setRows] = useState<Row[]>(() =>
        initial.map((row, index) => ({
            key: index,
            id: row.id,
            description: row.description,
            amount: formatCentsAsReais(row.amount),
            date: row.date ?? "",
            received: false,
            method: "pix",
        })),
    );
    const [nextKey, setNextKey] = useState(initial.length);
    const { run, pending, fieldErrors, formError } = useAction();

    const change = (key: number, patch: Partial<Row>) =>
        setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));

    const sum =
        received.reduce((acc, row) => acc + row.amount, 0) +
        rows.reduce((acc, row) => acc + (parseReaisToCents(row.amount) ?? 0), 0);
    const difference = sum - total;

    return (
        <Modal
            title={isNew ? "Planejar recebimentos" : "Editar recebimentos"}
            subtitle={subtitle}
            onClose={onClose}
            wide
        >
            <form
                noValidate
                className="space-y-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    void run(
                        () =>
                            saveProposalReceivables({
                                proposalId,
                                rows: rows.map(({ id, description, amount, date, received: done, method }) => ({
                                    id,
                                    description,
                                    amount,
                                    date,
                                    ...(done && { received: { date, method } }),
                                })),
                            }),
                        onClose,
                    );
                }}
            >
                {received.length > 0 && (
                    <ul className="space-y-1.5 text-sm text-admin-muted">
                        {received.map((row) => (
                            <li key={row.id} className="flex justify-between gap-3">
                                <span className="min-w-0 wrap-break-word">
                                    {row.description} · recebido em {formatDayMonth(row.date)}
                                </span>
                                <span className="tabular-nums">{formatBRL(row.amount)}</span>
                            </li>
                        ))}
                    </ul>
                )}

                <ul className="space-y-3">
                    {rows.map((row, index) => {
                        const canReceive = row.date !== "" && row.date <= today;
                        const n = index + 1;
                        return (
                            <li key={row.key} className="rounded-xl border border-admin-line p-3">
                                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_7.5rem_10rem_auto]">
                                    <input
                                        aria-label={`Descrição da linha ${n}`}
                                        placeholder="Descrição"
                                        value={row.description}
                                        maxLength={100}
                                        onChange={(event) => change(row.key, { description: event.target.value })}
                                        className={rowInput}
                                    />
                                    <button
                                        type="button"
                                        aria-label={`Remover linha ${n}`}
                                        title="Remover linha"
                                        onClick={() => setRows((current) => current.filter((other) => other.key !== row.key))}
                                        className="cursor-pointer rounded-lg px-2 text-admin-muted hover:text-rose-300 sm:order-last"
                                    >
                                        <CloseIcon className="size-4" />
                                    </button>
                                    <div className="col-span-2 grid grid-cols-2 gap-2 sm:contents">
                                        <input
                                            aria-label={`Valor da linha ${n}`}
                                            inputMode="decimal"
                                            autoComplete="off"
                                            placeholder="0,00"
                                            value={row.amount}
                                            onChange={(event) => change(row.key, { amount: event.target.value })}
                                            className={rowInput}
                                        />
                                        <input
                                            aria-label={`Data prevista da linha ${n}`}
                                            type="date"
                                            value={row.date}
                                            onChange={(event) => {
                                                const date = event.target.value;
                                                change(row.key, {
                                                    date,
                                                    ...((date === "" || date > today) && { received: false }),
                                                });
                                            }}
                                            className={rowInput}
                                        />
                                    </div>
                                </div>
                                {canReceive && (
                                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                                        <label className="flex cursor-pointer items-center gap-2">
                                            <input
                                                type="checkbox"
                                                checked={row.received}
                                                onChange={(event) => change(row.key, { received: event.target.checked })}
                                                className="size-4 accent-dourado"
                                            />
                                            Já recebi
                                        </label>
                                        {row.received && (
                                            <label className="flex items-center gap-2 text-admin-muted">
                                                em {formatDayMonth(row.date)} ·
                                                <select
                                                    aria-label={`Como recebi a linha ${n}`}
                                                    value={row.method}
                                                    onChange={(event) =>
                                                        change(row.key, { method: event.target.value as ReceiptMethod })
                                                    }
                                                    className="rounded-md border border-admin-line bg-admin-raised px-2 py-1 text-base text-admin-text sm:text-sm"
                                                >
                                                    {receiptMethods.map((method) => (
                                                        <option key={method} value={method}>
                                                            {receiptMethodLabel[method]}
                                                        </option>
                                                    ))}
                                                </select>
                                            </label>
                                        )}
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>

                <button
                    type="button"
                    onClick={() => {
                        setRows((current) => [
                            ...current,
                            { key: nextKey, description: "", amount: "", date: "", received: false, method: "pix" },
                        ]);
                        setNextKey(nextKey + 1);
                    }}
                    className="cursor-pointer text-sm text-dourado hover:underline"
                >
                    + Linha
                </button>

                <div className="border-t border-admin-line pt-3 text-sm">
                    <p className="tabular-nums">
                        Soma: {formatBRL(sum)} · {totalLabel}: {formatBRL(total)}
                        {difference === 0 && <span className="text-admin-success"> ✓</span>}
                    </p>
                    {difference !== 0 && (
                        <p className="mt-1 text-amber-200">
                            A soma está {formatBRL(Math.abs(difference))} {difference < 0 ? "abaixo" : "acima"} do total.{" "}
                            <span className="text-admin-muted">
                                O aviso não impede salvar: pode ser um desconto combinado.
                            </span>
                        </p>
                    )}
                    {!live && rows.some((row) => row.date === "") && (
                        <p className="mt-1 text-admin-muted">
                            Sem data: quando o site for marcado no ar, a linha ganha essa data.
                        </p>
                    )}
                </div>

                <ModalFooter error={fieldErrors.rows?.[0] ?? formError}>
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
