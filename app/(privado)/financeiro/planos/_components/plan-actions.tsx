"use client";

import { useState } from "react";
import { formatDayMonth } from "@/lib/dates";
import { formatCentsAsReais, parseReaisToCents } from "@/lib/money";
import { cancelReasonLabel, cancelReasons, editOpenDue, type CancelReason, type OpenDue } from "@/lib/plans";
import { formatBRL } from "@/lib/proposal-calc";
import { buttonPrimary, buttonSecondary } from "../../../_components/page-header";
import { Modal, ModalFooter } from "../../../_components/modal";
import { useAction } from "../../../_components/use-action";
import { Field, inputClass } from "../../../propostas/_components/proposal-form";
import { cancelPlan, updatePlan } from "../actions";

type PlanActionsProps = {
    planId: string;
    today: string;
    value: number;
    dueDay: number;
    billingStartsAt: string;
    // Mensalidades ainda não recebidas, em ordem de data.
    openDues: OpenDue[];
    subtitle: string;
};

export function PlanActions(props: PlanActionsProps) {
    const [open, setOpen] = useState<"edit" | "cancel" | null>(null);
    const close = () => setOpen(null);
    return (
        <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setOpen("edit")} className={`cursor-pointer ${buttonSecondary}`}>
                Editar
            </button>
            <button type="button" onClick={() => setOpen("cancel")} className={`cursor-pointer ${buttonSecondary}`}>
                Cancelar plano
            </button>
            {open === "edit" && <EditPlanModal {...props} onClose={close} />}
            {open === "cancel" && <CancelPlanModal {...props} onClose={close} />}
        </div>
    );
}

function EditPlanModal({
    planId,
    today,
    value: currentValue,
    dueDay: currentDueDay,
    billingStartsAt,
    openDues,
    subtitle,
    onClose,
}: PlanActionsProps & { onClose: () => void }) {
    const [value, setValue] = useState(formatCentsAsReais(currentValue));
    const [from, setFrom] = useState(openDues.find((due) => due.date >= today)?.date ?? today);
    const [dueDay, setDueDay] = useState(String(currentDueDay));
    const { run, pending, fieldErrors, formError } = useAction();

    const cents = parseReaisToCents(value);
    const day = Number(dueDay);
    const dayIsValid = Number.isInteger(day) && day >= 1 && day <= 31;
    const preview =
        cents === null || from === "" || !dayIsValid
            ? []
            : openDues.map((due) => ({
                  before: due,
                  after: editOpenDue(
                      due,
                      { value: cents, from, dueDay: day === currentDueDay ? null : day },
                      { today, billingStartsAt },
                  ),
              }));

    return (
        <Modal title="Editar plano" subtitle={subtitle} onClose={onClose}>
            <form
                noValidate
                className="space-y-5"
                onSubmit={(event) => {
                    event.preventDefault();
                    void run(() => updatePlan({ planId, value, from, dueDay }), onClose);
                }}
            >
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Valor por mês" htmlFor="edit-plan-value" errors={fieldErrors.value}>
                        <input
                            id="edit-plan-value"
                            inputMode="decimal"
                            autoComplete="off"
                            value={value}
                            onChange={(event) => setValue(event.target.value)}
                            className={inputClass}
                        />
                    </Field>
                    <Field label="Vale a partir de" htmlFor="edit-plan-from" errors={fieldErrors.from}>
                        <input
                            id="edit-plan-from"
                            type="date"
                            value={from}
                            onChange={(event) => setFrom(event.target.value)}
                            className={inputClass}
                        />
                    </Field>
                </div>
                <Field label="Dia de vencimento" htmlFor="edit-plan-day" errors={fieldErrors.dueDay}>
                    <input
                        id="edit-plan-day"
                        inputMode="numeric"
                        autoComplete="off"
                        value={dueDay}
                        onChange={(event) => setDueDay(event.target.value)}
                        className={`${inputClass} max-w-24`}
                    />
                </Field>

                {preview.length > 0 && (
                    <ul className="space-y-2 rounded-xl border border-dourado/25 bg-dourado/[0.07] p-4 text-sm">
                        {preview.map(({ before, after }) => {
                            const changed = before.date !== after.date || before.value !== after.value;
                            return (
                                <li key={before.date} className="flex justify-between gap-3 tabular-nums">
                                    <span className="text-admin-muted">
                                        {before.date !== after.date && `${formatDayMonth(before.date)} → `}
                                        {formatDayMonth(after.date)}
                                    </span>
                                    <span className={changed ? "text-dourado" : "text-admin-muted"}>
                                        {after.value === 0 ? "sem cobrança" : formatBRL(after.value)}
                                        {!changed && " (não muda)"}
                                    </span>
                                </li>
                            );
                        })}
                    </ul>
                )}
                <p className="text-xs text-admin-muted">Mensalidades já recebidas não mudam.</p>

                <ModalFooter error={formError}>
                    <button type="button" onClick={onClose} className={`cursor-pointer ${buttonSecondary}`}>
                        Voltar
                    </button>
                    <button type="submit" disabled={pending} className={`cursor-pointer disabled:opacity-60 ${buttonPrimary}`}>
                        {pending ? "Salvando..." : "Salvar"}
                    </button>
                </ModalFooter>
            </form>
        </Modal>
    );
}

function CancelPlanModal({ planId, today, subtitle, openDues, onClose }: PlanActionsProps & { onClose: () => void }) {
    const [date, setDate] = useState(today);
    const [reason, setReason] = useState<CancelReason | "">("");
    const [note, setNote] = useState("");
    const { run, pending, fieldErrors, formError } = useAction();
    const kept = openDues.filter((due) => due.date <= date);

    return (
        <Modal title="Cancelar plano" subtitle={subtitle} onClose={onClose}>
            <form
                noValidate
                className="space-y-5"
                onSubmit={(event) => {
                    event.preventDefault();
                    void run(
                        () => cancelPlan({ planId, cancelledAt: date, reason, ...(reason === "other" && { note }) }),
                        onClose,
                    );
                }}
            >
                <Field label="Cancelado em" htmlFor="cancel-date" errors={fieldErrors.cancelledAt}>
                    <input
                        id="cancel-date"
                        type="date"
                        value={date}
                        onChange={(event) => setDate(event.target.value)}
                        className={inputClass}
                    />
                </Field>
                <fieldset className="space-y-2">
                    <legend className="mb-1.5 text-sm">Motivo</legend>
                    {cancelReasons.map((option) => (
                        <label
                            key={option}
                            className="flex cursor-pointer items-center gap-3 rounded-lg border border-admin-line px-3 py-2.5 text-sm text-admin-muted transition-colors duration-150 has-checked:border-dourado has-checked:text-admin-text"
                        >
                            <input
                                type="radio"
                                name="cancel-reason"
                                checked={reason === option}
                                onChange={() => setReason(option)}
                                className="accent-dourado"
                            />
                            {cancelReasonLabel[option]}
                        </label>
                    ))}
                    {fieldErrors.reason && (
                        <p role="alert" className="text-sm text-red-300">
                            {fieldErrors.reason[0]}
                        </p>
                    )}
                </fieldset>
                {reason === "other" && (
                    <Field label="Qual motivo?" htmlFor="cancel-note" errors={fieldErrors.note}>
                        <input
                            id="cancel-note"
                            value={note}
                            maxLength={200}
                            onChange={(event) => setNote(event.target.value)}
                            className={inputClass}
                        />
                    </Field>
                )}
                {date !== "" && (
                    <p className="text-sm text-admin-muted">
                        Somem as mensalidades depois de {formatDayMonth(date)} que não foram recebidas.{" "}
                        {kept.length > 0 &&
                            `Continua a receber: ${kept.map((due) => `${formatDayMonth(due.date)} (${formatBRL(due.value)})`).join(", ")}. `}
                        Plano cancelado não volta.
                    </p>
                )}
                <ModalFooter error={formError}>
                    <button type="button" onClick={onClose} className={`cursor-pointer ${buttonSecondary}`}>
                        Voltar
                    </button>
                    <button
                        type="submit"
                        disabled={pending}
                        className="cursor-pointer rounded-full border border-rose-300/40 bg-rose-300/10 px-4 py-2 text-sm text-rose-300 transition-colors duration-150 hover:bg-rose-300/20 disabled:opacity-60"
                    >
                        {pending ? "Cancelando..." : "Cancelar plano"}
                    </button>
                </ModalFooter>
            </form>
        </Modal>
    );
}
