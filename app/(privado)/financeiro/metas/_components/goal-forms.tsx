"use client";

import { useState, type ReactNode } from "react";
import { capacityOf, hoursDecimal, minutesToInput, parseHours, pluralProjects, type Capacity } from "@/lib/goals";
import { formatCentsAsReais } from "@/lib/money";
import { Modal, ModalFooter } from "../../../_components/modal";
import { buttonPrimary, buttonSecondary } from "../../../_components/page-header";
import { useAction } from "../../../_components/use-action";
import { Field, inputClass } from "../../../propostas/_components/proposal-form";
import { smallSecondary } from "../../receber/_components/styles";
import { saveCapacity, saveGoal, saveLongTermGoal } from "../actions";

// Formulário de janela: envio, erro geral e botões, iguais nas três edições desta tela.
function ModalForm({
    onSubmit,
    onClose,
    pending,
    error,
    children,
}: {
    onSubmit: () => void;
    onClose: () => void;
    pending: boolean;
    error: string | null;
    children: ReactNode;
}) {
    return (
        <form
            noValidate
            className="space-y-5"
            onSubmit={(event) => {
                event.preventDefault();
                onSubmit();
            }}
        >
            {children}
            <ModalFooter error={error}>
                <button type="button" onClick={onClose} className={`cursor-pointer ${buttonSecondary}`}>
                    Cancelar
                </button>
                <button type="submit" disabled={pending} className={`cursor-pointer disabled:opacity-60 ${buttonPrimary}`}>
                    {pending ? "Salvando..." : "Salvar"}
                </button>
            </ModalFooter>
        </form>
    );
}

function NumberInput({
    id,
    value,
    onChange,
    placeholder,
}: {
    id: string;
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
}) {
    return (
        <input
            id={id}
            inputMode="decimal"
            autoComplete="off"
            placeholder={placeholder}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className={inputClass}
        />
    );
}

type GoalProps = { month: string; monthLabel: string; projects: number; value: number | null; suggestion: string };

export function EditGoalButton(props: GoalProps) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                aria-label={`Editar meta de ${props.monthLabel}`}
                className={smallSecondary}
            >
                Editar
            </button>
            {open && <GoalModal {...props} onClose={() => setOpen(false)} />}
        </>
    );
}

function GoalModal({ month, monthLabel, projects, value, suggestion, onClose }: GoalProps & { onClose: () => void }) {
    const [projectsText, setProjects] = useState(String(projects));
    const [valueText, setValue] = useState(value === null ? "" : formatCentsAsReais(value));
    const { run, pending, fieldErrors, formError } = useAction();
    return (
        <Modal title={`Meta de ${monthLabel}`} onClose={onClose}>
            <ModalForm
                onSubmit={() => void run(() => saveGoal({ month, projects: projectsText, value: valueText }), onClose)}
                onClose={onClose}
                pending={pending}
                error={formError}
            >
                <div className="grid grid-cols-2 gap-4">
                    <Field label="Projetos fechados" htmlFor="goal-projects" errors={fieldErrors.projects}>
                        <NumberInput id="goal-projects" value={projectsText} onChange={setProjects} />
                    </Field>
                    <Field label="Valor fechado" htmlFor="goal-value" errors={fieldErrors.value}>
                        <NumberInput id="goal-value" placeholder="0,00" value={valueText} onChange={setValue} />
                    </Field>
                </div>
                <p className="text-sm text-admin-muted">Sugerida: {suggestion}</p>
            </ModalForm>
        </Modal>
    );
}

export function EditLongTermButton({ value }: { value: number }) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                aria-label="Editar meta de longo prazo"
                className={smallSecondary}
            >
                Editar
            </button>
            {open && <LongTermModal value={value} onClose={() => setOpen(false)} />}
        </>
    );
}

function LongTermModal({ value, onClose }: { value: number; onClose: () => void }) {
    const [text, setText] = useState(formatCentsAsReais(value));
    const { run, pending, fieldErrors, formError } = useAction();
    return (
        <Modal title="Meta de longo prazo" subtitle="Quanto você quer receber por mês" onClose={onClose}>
            <ModalForm
                onSubmit={() => void run(() => saveLongTermGoal({ value: text }), onClose)}
                onClose={onClose}
                pending={pending}
                error={formError}
            >
                <Field label="Valor por mês" htmlFor="long-term-value" errors={fieldErrors.value}>
                    <NumberInput id="long-term-value" value={text} onChange={setText} />
                </Field>
            </ModalForm>
        </Modal>
    );
}

type CapacityProps = { settings: Capacity; plans: number; measured: number[] };

export function EditCapacityButton(props: CapacityProps) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button type="button" onClick={() => setOpen(true)} aria-label="Ajustar capacidade" className={smallSecondary}>
                Ajustar
            </button>
            {open && <CapacityModal {...props} onClose={() => setOpen(false)} />}
        </>
    );
}

function CapacityModal({ settings, plans, measured, onClose }: CapacityProps & { onClose: () => void }) {
    const [weeklyHours, setWeekly] = useState(minutesToInput(settings.weeklyMinutes));
    const [paidPercent, setPaid] = useState(String(settings.paidPercent));
    const [projectHours, setProject] = useState(minutesToInput(settings.projectMinutes));
    const [planHours, setPlan] = useState(minutesToInput(settings.planMinutes));
    const { run, pending, fieldErrors, formError } = useAction();

    const weeklyMinutes = parseHours(weeklyHours);
    const projectMinutes = parseHours(projectHours);
    const planMinutes = parseHours(planHours);
    const percent = Number(paidPercent);
    const preview =
        weeklyMinutes && projectMinutes && planMinutes !== null && Number.isInteger(percent) && percent >= 1 && percent <= 100
            ? capacityOf({ weeklyMinutes, projectMinutes, planMinutes, paidPercent: percent }, plans, measured)
            : null;

    return (
        <Modal title="Suas horas" onClose={onClose}>
            <ModalForm
                onSubmit={() => void run(() => saveCapacity({ weeklyHours, paidPercent, projectHours, planHours }), onClose)}
                onClose={onClose}
                pending={pending}
                error={formError}
            >
                <div className="grid grid-cols-2 gap-4">
                    <Field label="Horas por semana" htmlFor="capacity-weekly" errors={fieldErrors.weeklyHours}>
                        <NumberInput id="capacity-weekly" value={weeklyHours} onChange={setWeekly} />
                    </Field>
                    <Field label="% das horas pagas" htmlFor="capacity-paid" errors={fieldErrors.paidPercent}>
                        <NumberInput id="capacity-paid" value={paidPercent} onChange={setPaid} />
                    </Field>
                    <Field
                        label="Horas por projeto"
                        htmlFor="capacity-project"
                        hint={measured.length > 0 ? "Parada: a conta usa o tempo medido." : undefined}
                        errors={fieldErrors.projectHours}
                    >
                        <NumberInput id="capacity-project" value={projectHours} onChange={setProject} />
                    </Field>
                    <Field label="Horas por plano/mês" htmlFor="capacity-plan" errors={fieldErrors.planHours}>
                        <NumberInput id="capacity-plan" value={planHours} onChange={setPlan} />
                    </Field>
                </div>
                <div className="text-sm text-admin-muted" aria-live="polite">
                    {preview && (
                        <p className="text-admin-text tabular-nums">
                            {weeklyHours} × 4,33 × {paidPercent}% = {hoursDecimal(preview.paidMinutes, true)} −{" "}
                            {hoursDecimal(preview.plansMinutes)} = {hoursDecimal(preview.freeMinutes, true)} ÷{" "}
                            {hoursDecimal(preview.projectMinutes)} = {pluralProjects(preview.projects)}
                        </p>
                    )}
                    <p className="mt-1">A meta deste mês só muda se você editar.</p>
                </div>
            </ModalForm>
        </Modal>
    );
}
