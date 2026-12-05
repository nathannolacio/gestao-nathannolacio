"use client";

import { useToast } from "../../../_components/toast";
import { useAction } from "../../../_components/use-action";
import { smallSecondary } from "../../receber/_components/styles";
import { stopSeries } from "../actions";

export function StopSeriesButton({ id, description }: { id: string; description: string }) {
    const { run, pending, formError } = useAction();
    const toast = useToast();
    return (
        <>
            <button
                type="button"
                disabled={pending}
                onClick={async () => {
                    if (!window.confirm(`Encerrar "${description}"? As próximas são apagadas e as já pagas ficam.`)) return;
                    if (await run(() => stopSeries({ id }))) toast(`${description} não repete mais`);
                }}
                className={smallSecondary}
            >
                {pending ? "Encerrando..." : "Encerrar"}
            </button>
            {formError && (
                <span role="alert" className="self-center text-xs text-red-300">
                    {formError}
                </span>
            )}
        </>
    );
}
