"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { dayOf, formatDayMonth } from "@/lib/dates";
import {
    expenseCategories,
    expenseCategoryLabel,
    expenseScopes,
    isPaid,
    repeatPreview,
    scopeHint,
    type ExpenseCategory,
    type ExpenseFrequency,
    type ExpenseScope,
} from "@/lib/expenses";
import { formatCentsAsReais, parseReaisToCents } from "@/lib/money";
import { formatBRL } from "@/lib/proposal-calc";
import { ChoicePills } from "../../../_components/choice-pills";
import { Modal, ModalFooter } from "../../../_components/modal";
import { buttonPrimary, buttonSecondary } from "../../../_components/page-header";
import { useToast } from "../../../_components/toast";
import { useAction } from "../../../_components/use-action";
import { Field, inputClass } from "../../../propostas/_components/proposal-form";
import { createExpense, deleteExpense, updateExpense, updateSeries } from "../actions";

export type ExpenseItem = {
    // Da despesa; na página "Despesas que repetem", da regra.
    id: string;
    description: string;
    category: ExpenseCategory;
    amount: number;
    date: string;
    series: {
        label: string;
        frequency: ExpenseFrequency;
        amount: number;
        // Soma das já pagas, para o aviso de "Todas".
        paidTotal: number;
        hasNext: boolean;
    } | null;
};

const categoryOptions = expenseCategories.map((value) => ({ value, label: expenseCategoryLabel[value] }));
const repeatOptions = [
    { value: "none", label: "Não" },
    { value: "monthly", label: "Todo mês" },
    { value: "yearly", label: "Todo ano" },
] as const;
const endOptions = [
    { value: "never", label: "Nunca" },
    { value: "after", label: "Depois de N vezes" },
] as const;
const scopeLabel: Record<ExpenseScope, string> = { one: "Só esta", following: "Esta e as próximas", all: "Todas" };

// `autoOpen` vem de ?nova=1 (menu "Novo" e busca): ao fechar, a URL volta a ficar limpa.
export function NewExpenseButton({
    today,
    autoOpen = false,
    closeHref,
    className,
}: {
    today: string;
    autoOpen?: boolean;
    closeHref?: string;
    className?: string;
}) {
    const [open, setOpen] = useState(false);
    const router = useRouter();
    return (
        <>
            <button type="button" onClick={() => setOpen(true)} className={`cursor-pointer ${className ?? buttonPrimary}`}>
                + Nova despesa
            </button>
            {(open || autoOpen) && (
                <ExpenseModal
                    today={today}
                    onClose={() => {
                        setOpen(false);
                        if (autoOpen && closeHref) router.replace(closeHref, { scroll: false });
                    }}
                />
            )}
        </>
    );
}

// Abre a mesma janela preenchida. `fromSeries`: página "Despesas que repetem", sem a opção "Só esta".
export function EditExpenseButton({
    item,
    today,
    fromSeries = false,
    className,
    children,
}: {
    item: ExpenseItem;
    today: string;
    fromSeries?: boolean;
    className?: string;
    children: ReactNode;
}) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button type="button" onClick={() => setOpen(true)} className={`cursor-pointer ${className ?? ""}`}>
                {children}
            </button>
            {open && <ExpenseModal item={item} today={today} fromSeries={fromSeries} onClose={() => setOpen(false)} />}
        </>
    );
}

function ExpenseModal({
    item,
    today,
    fromSeries = false,
    onClose,
}: {
    item?: ExpenseItem;
    today: string;
    fromSeries?: boolean;
    onClose: () => void;
}) {
    const series = item?.series ?? null;
    const [amount, setAmount] = useState(item ? formatCentsAsReais(item.amount) : "");
    const [description, setDescription] = useState(item?.description ?? "");
    const [category, setCategory] = useState<ExpenseCategory | null>(item?.category ?? null);
    const [date, setDate] = useState(item?.date ?? today);
    const [repeat, setRepeat] = useState<"none" | ExpenseFrequency>("none");
    const [ends, setEnds] = useState<"never" | "after">("never");
    const [times, setTimes] = useState("");
    const [scope, setScope] = useState<ExpenseScope>(fromSeries ? "following" : "one");
    // Pergunta em aberto: mudar ou apagar todas, quando há despesas já pagas no meio.
    const [confirming, setConfirming] = useState<"save" | "delete" | null>(null);
    const { run, pending, fieldErrors, formError } = useAction();
    const toast = useToast();

    const cents = parseReaisToCents(amount);
    const timesNumber = Number(times);
    const validTimes = ends === "never" || (Number.isInteger(timesNumber) && timesNumber >= 2 && timesNumber <= 120);
    const touchesPaid = series !== null && scope === "all" && series.paidTotal > 0;

    async function save() {
        const values = { amount, description, category, date };
        const ok = await run(() => {
            if (!item) {
                return createExpense({
                    ...values,
                    repeat: repeat === "none" ? undefined : { frequency: repeat, occurrences: ends === "after" ? times || "0" : "" },
                });
            }
            if (fromSeries) return updateSeries({ id: item.id, ...values, scope });
            return updateExpense({
                id: item.id,
                ...values,
                scope: series ? scope : undefined,
                repeat:
                    series || repeat === "none"
                        ? undefined
                        : { frequency: repeat, occurrences: ends === "after" ? times || "0" : "" },
            });
        }, onClose);
        if (ok) toast(item ? "Despesa atualizada" : `Despesa salva em ${formatDayMonth(date)}`);
        else setConfirming(null);
    }

    async function remove() {
        if (!item) return;
        const ok = await run(() => deleteExpense({ id: item.id, scope: series ? scope : undefined }), onClose);
        if (ok) toast(series && scope !== "one" ? "Despesas apagadas" : "Despesa apagada");
        else setConfirming(null);
    }

    if (confirming && series) {
        const deleting = confirming === "delete";
        return (
            <Modal title={deleting ? "Apagar todas?" : "Mudar todas?"} onClose={() => setConfirming(null)}>
                <p className="text-sm">
                    Isso {deleting ? "apaga" : "muda"} {formatBRL(series.paidTotal)} em despesas já pagas.
                </p>
                <p className="mt-2 mb-5 text-sm text-admin-muted">
                    As despesas pagas são registros seus: {deleting ? "apagar" : "mudar"} todas altera também os meses que já
                    passaram no Resumo.
                </p>
                <ModalFooter error={formError}>
                    <button type="button" onClick={() => setConfirming(null)} className={`cursor-pointer ${buttonSecondary}`}>
                        Voltar
                    </button>
                    <button
                        type="button"
                        disabled={pending}
                        onClick={() => void (deleting ? remove() : save())}
                        className={`cursor-pointer disabled:opacity-60 ${buttonPrimary}`}
                    >
                        {pending ? "Salvando..." : deleting ? "Apagar todas" : "Mudar todas"}
                    </button>
                </ModalFooter>
            </Modal>
        );
    }

    return (
        <Modal
            title={item ? "Editar despesa" : "Nova despesa"}
            subtitle={item && `${item.description} · ${formatDayMonth(item.date)}${series ? ` · ↻ ${series.label}` : ""}`}
            onClose={onClose}
        >
            <form
                noValidate
                className="space-y-5"
                onSubmit={(event) => {
                    event.preventDefault();
                    if (touchesPaid) setConfirming("save");
                    else void save();
                }}
            >
                <Field label="Valor" htmlFor="expense-amount" errors={fieldErrors.amount}>
                    <input
                        id="expense-amount"
                        autoFocus
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="0,00"
                        value={amount}
                        onChange={(event) => setAmount(event.target.value)}
                        className={`${inputClass} font-display text-2xl tabular-nums`}
                    />
                </Field>
                <Field label="Descrição" htmlFor="expense-description" errors={fieldErrors.description}>
                    <input
                        id="expense-description"
                        value={description}
                        maxLength={100}
                        autoComplete="off"
                        onChange={(event) => setDescription(event.target.value)}
                        className={inputClass}
                    />
                </Field>
                <ChoicePills
                    legend="Categoria"
                    name="expense-category"
                    options={categoryOptions}
                    value={category}
                    onChange={setCategory}
                    error={fieldErrors.category?.[0]}
                />
                <Field label="Data" htmlFor="expense-date" errors={fieldErrors.date}>
                    <input
                        id="expense-date"
                        type="date"
                        value={date}
                        onChange={(event) => setDate(event.target.value)}
                        className={inputClass}
                    />
                </Field>

                {series ? (
                    <fieldset>
                        <legend className="mb-1.5 text-sm">Aplicar a mudança em</legend>
                        <div className="space-y-2">
                            {expenseScopes
                                .filter((option) => !fromSeries || option !== "one")
                                .map((option) => (
                                    <label
                                        key={option}
                                        className="flex cursor-pointer gap-3 rounded-lg border border-admin-line px-3 py-2.5 has-checked:border-dourado"
                                    >
                                        <input
                                            type="radio"
                                            name="expense-scope"
                                            checked={scope === option}
                                            onChange={() => setScope(option)}
                                            className="mt-1 accent-dourado"
                                        />
                                        <span>
                                            <span className="block text-sm">{scopeLabel[option]}</span>
                                            <span className="block text-xs text-admin-muted">
                                                {scopeHint(option, {
                                                    date: item!.date,
                                                    amount: cents ?? item!.amount,
                                                    seriesAmount: series.amount,
                                                    frequency: series.frequency,
                                                    hasNext: series.hasNext,
                                                })}
                                            </span>
                                        </span>
                                    </label>
                                ))}
                        </div>
                    </fieldset>
                ) : (
                    <>
                        <ChoicePills
                            legend="Repete"
                            name="expense-repeat"
                            options={repeatOptions}
                            value={repeat}
                            onChange={setRepeat}
                        />
                        {repeat !== "none" && (
                            <div>
                                <ChoicePills
                                    legend="Termina"
                                    name="expense-ends"
                                    options={endOptions}
                                    value={ends}
                                    onChange={setEnds}
                                />
                                {ends === "after" && (
                                    <label className="mt-3 flex items-center gap-2 text-sm text-admin-muted">
                                        Contando esta, são
                                        <input
                                            inputMode="numeric"
                                            aria-label="Quantas vezes"
                                            value={times}
                                            onChange={(event) => setTimes(event.target.value.replace(/\D/g, "").slice(0, 3))}
                                            className={`${inputClass} w-20 text-center`}
                                        />
                                        vezes
                                    </label>
                                )}
                                {fieldErrors.repeat && (
                                    <p role="alert" className="mt-1.5 text-sm text-red-300">
                                        {fieldErrors.repeat[0]}
                                    </p>
                                )}
                            </div>
                        )}
                    </>
                )}

                <ModalFooter error={formError}>
                    {item && !fromSeries && (
                        <button
                            type="button"
                            disabled={pending}
                            onClick={() => {
                                if (touchesPaid) setConfirming("delete");
                                else if (window.confirm(deleteQuestion(item, series ? scope : "one"))) void remove();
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

                {!series && cents !== null && cents > 0 && date && (
                    <p className="text-sm text-admin-muted" aria-live="polite">
                        {repeat === "none"
                            ? isPaid(date, today)
                                ? "Conta como paga."
                                : `Fica prevista e conta como paga em ${formatDayMonth(date)}.`
                            : validTimes
                              ? repeatPreview(
                                    { amount: cents, date, frequency: repeat, occurrences: ends === "after" ? timesNumber : null },
                                    today,
                                )
                              : "Informe de 2 a 120 vezes."}
                        {repeat === "monthly" && dayOf(date) > 28 && " Em mês mais curto, vale o último dia."}
                    </p>
                )}
            </form>
        </Modal>
    );
}

function deleteQuestion(item: ExpenseItem, scope: ExpenseScope) {
    const name = `"${item.description}"`;
    if (scope === "all") return `Apagar todas as despesas ${name}?`;
    if (scope === "following") return `Apagar ${name} de ${formatDayMonth(item.date)} em diante?`;
    return `Apagar ${name} de ${formatDayMonth(item.date)}?`;
}
