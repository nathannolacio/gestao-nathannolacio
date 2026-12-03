"use client";

import { useState } from "react";
import { addDays } from "@/lib/leads";
import { formatBRL } from "@/lib/proposal-calc";
import { minutesToInput } from "@/lib/goals";
import { formatCentsAsReais, parseReaisToCents } from "@/lib/money";
import { DEFAULT_PLAN_VALUE } from "@/lib/plans";
import { buttonPrimary, buttonSecondary } from "../../../_components/page-header";
import { Modal, ModalFooter } from "../../../_components/modal";
import { useAction } from "../../../_components/use-action";
import { Field, inputClass } from "../../../propostas/_components/proposal-form";
import { createPlan, setProposalHours, setProposalLive, unsetProposalLive } from "../actions";
import { PlanPreview } from "./plan-preview";

const presetClass =
    "cursor-pointer rounded-md border border-admin-line px-2.5 py-1 text-xs text-admin-muted " +
    "transition-colors duration-150 hover:border-dourado hover:text-admin-text aria-pressed:border-dourado/60 aria-pressed:text-dourado";

type LiveProps = {
    proposalId: string;
    subtitle: string;
    today: string;
    // Nula = ainda em execução.
    liveAt: string | null;
    // Valor do plano que será criado (ou refeito). Nulo = proposta sem plano mensal.
    planValue: number | null;
    // Já há mensalidade recebida ou o plano foi cancelado: mudar a data não mexe nas cobranças.
    locked: boolean;
};

// "Marcar site no ar" e, depois, "Editar data": a mesma janela.
export function LiveDateButton(props: LiveProps) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className={`cursor-pointer ${props.liveAt === null ? buttonPrimary : buttonSecondary}`}
            >
                {props.liveAt === null ? "Marcar site no ar" : "Editar data"}
            </button>
            {open && <LiveDateModal {...props} onClose={() => setOpen(false)} />}
        </>
    );
}

function LiveDateModal({ proposalId, subtitle, today, liveAt, planValue, locked, onClose }: LiveProps & { onClose: () => void }) {
    const [date, setDate] = useState(liveAt ?? today);
    const [hours, setHours] = useState("");
    const { run, pending, fieldErrors, formError } = useAction();
    const yesterday = addDays(today, -1);

    return (
        <Modal title="Quando o site foi ao ar?" subtitle={subtitle} onClose={onClose}>
            <form
                noValidate
                className="space-y-5"
                onSubmit={(event) => {
                    event.preventDefault();
                    void run(
                        // Ao corrigir a data, as horas já informadas ficam como estão.
                        () => setProposalLive({ proposalId, liveAt: date, hours: liveAt === null ? hours : undefined }),
                        onClose,
                    );
                }}
            >
                <Field label="Data em que o site foi ao ar" htmlFor="live-date" errors={fieldErrors.liveAt}>
                    <input
                        id="live-date"
                        type="date"
                        max={today}
                        value={date}
                        onChange={(event) => setDate(event.target.value)}
                        className={inputClass}
                    />
                    <div className="flex gap-1.5 pt-1">
                        <button type="button" aria-pressed={date === today} onClick={() => setDate(today)} className={presetClass}>
                            Hoje
                        </button>
                        <button
                            type="button"
                            aria-pressed={date === yesterday}
                            onClick={() => setDate(yesterday)}
                            className={presetClass}
                        >
                            Ontem
                        </button>
                    </div>
                </Field>

                {liveAt === null && <HoursField value={hours} onChange={setHours} errors={fieldErrors.hours} />}

                {locked ? (
                    <p className="text-sm text-admin-muted">Só a data muda. As mensalidades do plano ficam como estão.</p>
                ) : planValue === null ? (
                    <p className="text-sm text-admin-muted">
                        Esta proposta não tem plano mensal. Você pode criar um depois, aqui mesmo.
                    </p>
                ) : (
                    date !== "" && date <= today && <PlanPreview liveAt={date} value={planValue} today={today} />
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

function HoursField({ value, onChange, errors }: { value: string; onChange: (value: string) => void; errors?: string[] }) {
    return (
        <Field
            label="Horas gastas no projeto (opcional)"
            htmlFor="worked-hours"
            hint="Entra no tempo médio por projeto (Metas)."
            errors={errors}
        >
            <input
                id="worked-hours"
                inputMode="decimal"
                autoComplete="off"
                placeholder="Ex.: 7,5"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className={inputClass}
            />
        </Field>
    );
}

// "Informar horas" / "Editar horas" no bloco Projeto.
export function HoursButton({ proposalId, subtitle, minutes }: { proposalId: string; subtitle: string; minutes: number | null }) {
    const [open, setOpen] = useState(false);
    const label = minutes === null ? "Informar horas" : "Editar horas";
    return (
        <>
            <button type="button" onClick={() => setOpen(true)} className="cursor-pointer text-dourado hover:underline">
                {label}
            </button>
            {open && <HoursModal proposalId={proposalId} subtitle={subtitle} minutes={minutes} onClose={() => setOpen(false)} />}
        </>
    );
}

function HoursModal({
    proposalId,
    subtitle,
    minutes,
    onClose,
}: {
    proposalId: string;
    subtitle: string;
    minutes: number | null;
    onClose: () => void;
}) {
    const [hours, setHours] = useState(minutes === null ? "" : minutesToInput(minutes));
    const { run, pending, fieldErrors, formError } = useAction();
    return (
        <Modal title="Horas gastas no projeto" subtitle={subtitle} onClose={onClose}>
            <form
                noValidate
                className="space-y-5"
                onSubmit={(event) => {
                    event.preventDefault();
                    void run(() => setProposalHours({ proposalId, hours }), onClose);
                }}
            >
                <HoursField value={hours} onChange={setHours} errors={fieldErrors.hours} />
                <ModalFooter error={formError}>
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

export function UnsetLiveButton({ proposalId, hasPlan }: { proposalId: string; hasPlan: boolean }) {
    const [open, setOpen] = useState(false);
    const { run, pending, formError } = useAction();

    return (
        <>
            <button type="button" onClick={() => setOpen(true)} className={`cursor-pointer ${buttonSecondary}`}>
                Desmarcar no ar
            </button>
            {open && (
                <Modal title="Desmarcar site no ar?" onClose={() => setOpen(false)}>
                    <p className="mb-5 text-sm text-admin-muted">
                        O projeto volta para &quot;em execução&quot;.
                        {hasPlan && " O plano mensal e as mensalidades previstas são apagados."}
                    </p>
                    <ModalFooter error={formError}>
                        <button type="button" onClick={() => setOpen(false)} className={`cursor-pointer ${buttonSecondary}`}>
                            Voltar
                        </button>
                        <button
                            type="button"
                            disabled={pending}
                            onClick={() => void run(() => unsetProposalLive({ proposalId }), () => setOpen(false))}
                            className={`cursor-pointer disabled:opacity-60 ${buttonPrimary}`}
                        >
                            Desmarcar
                        </button>
                    </ModalFooter>
                </Modal>
            )}
        </>
    );
}

type NewPlanProps = { today: string; label: string; primary?: boolean; subtitle: string } & (
    | { proposalId: string; liveAt: string }
    | { clientId: string }
);

// "Criar plano" (proposta no ar sem plano: usa a data dela) e "Novo plano" (site fechado fora do sistema).
export function NewPlanButton(props: NewPlanProps) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className={`cursor-pointer ${props.primary ? buttonPrimary : buttonSecondary}`}
            >
                {props.label}
            </button>
            {open && <NewPlanModal {...props} onClose={() => setOpen(false)} />}
        </>
    );
}

function NewPlanModal({ onClose, ...props }: NewPlanProps & { onClose: () => void }) {
    const fromProposal = "proposalId" in props;
    const [value, setValue] = useState(formatCentsAsReais(DEFAULT_PLAN_VALUE));
    const [date, setDate] = useState(fromProposal ? props.liveAt : props.today);
    const { run, pending, fieldErrors, formError } = useAction();
    const cents = parseReaisToCents(value);

    return (
        <Modal title={fromProposal ? "Criar plano mensal" : "Novo plano mensal"} subtitle={props.subtitle} onClose={onClose}>
            <form
                noValidate
                className="space-y-5"
                onSubmit={(event) => {
                    event.preventDefault();
                    void run(
                        () =>
                            createPlan(
                                fromProposal
                                    ? { origin: "proposal", proposalId: props.proposalId, value }
                                    : { origin: "client", clientId: props.clientId, value, liveAt: date },
                            ),
                        onClose,
                    );
                }}
            >
                <Field
                    label="Valor por mês"
                    htmlFor="plan-value"
                    errors={fieldErrors.value}
                    hint={cents === 0 ? "Plano gratuito: não gera mensalidades." : undefined}
                >
                    <input
                        id="plan-value"
                        inputMode="decimal"
                        autoComplete="off"
                        value={value}
                        onChange={(event) => setValue(event.target.value)}
                        className={inputClass}
                    />
                </Field>
                {!fromProposal && (
                    <Field label="Site no ar em" htmlFor="plan-live" errors={fieldErrors.liveAt}>
                        <input
                            id="plan-live"
                            type="date"
                            max={props.today}
                            value={date}
                            onChange={(event) => setDate(event.target.value)}
                            className={inputClass}
                        />
                    </Field>
                )}
                {cents !== null && date !== "" && date <= props.today && (
                    <PlanPreview liveAt={date} value={cents} today={props.today} />
                )}
                <ModalFooter error={formError}>
                    <button type="button" onClick={onClose} className={`cursor-pointer ${buttonSecondary}`}>
                        Cancelar
                    </button>
                    <button type="submit" disabled={pending} className={`cursor-pointer disabled:opacity-60 ${buttonPrimary}`}>
                        {pending ? "Salvando..." : `Criar plano${cents ? ` de ${formatBRL(cents)}` : ""}`}
                    </button>
                </ModalFooter>
            </form>
        </Modal>
    );
}
