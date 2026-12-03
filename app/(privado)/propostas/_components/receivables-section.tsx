import type { receivables } from "@/db/schema";
import { formatDayMonth } from "@/lib/dates";
import { greetingName } from "@/lib/plans";
import { formatBRL } from "@/lib/proposal-calc";
import {
    agreedTotal,
    overdueMessage,
    receiptMethodLabel,
    receivedSummary,
    situationLabel,
    situationOf,
    suggestReceivables,
} from "@/lib/receivables";
import { ChargeLink } from "../../financeiro/receber/_components/charge-link";
import { PlanReceivablesButton } from "../../financeiro/receber/_components/plan-receivables-button";
import { ReceiveButton, UndoReceiveButton } from "../../financeiro/receber/_components/receive-button";

type Props = {
    proposal: {
        id: string;
        title: string;
        paymentMethod: "pix" | "split" | "card" | null;
        cardInstallments: number | null;
        liveAt: string | null;
    };
    client: { name: string; type: "PF" | "PJ"; legalRepName: string | null; phoneNumber: string };
    rows: (typeof receivables.$inferSelect)[];
    total: number;
    // Dia da aprovação em São Paulo.
    approvedAt: string;
    today: string;
};

// Bloco "Recebimentos" da proposta aprovada. A sugestão pela forma de pagamento só é gravada quando você salva.
export function ReceivablesSection({ proposal, client, rows, total, approvedAt, today }: Props) {
    const summary = receivedSummary(rows);
    const agreed = agreedTotal(total, proposal.paymentMethod);
    const isNew = rows.length === 0;
    const open = rows.filter((row) => row.receivedDate === null);

    const planButton = (
        <PlanReceivablesButton
            proposalId={proposal.id}
            subtitle={`${client.name} · ${proposal.title}`}
            totalLabel={proposal.paymentMethod === "pix" ? "Total da proposta no Pix" : "Total da proposta"}
            total={agreed}
            initial={
                isNew
                    ? suggestReceivables({
                          total,
                          method: proposal.paymentMethod,
                          installments: proposal.cardInstallments,
                          approvedAt,
                          liveAt: proposal.liveAt,
                      })
                    : open.map((row) => ({
                          id: row.id,
                          description: row.description,
                          amount: row.expectedAmount,
                          date: row.expectedDate,
                      }))
            }
            received={rows
                .filter((row) => row.receivedDate !== null)
                .map((row) => ({
                    id: row.id,
                    description: row.description,
                    amount: row.receivedAmount ?? 0,
                    date: row.receivedDate!,
                }))}
            isNew={isNew}
            live={proposal.liveAt !== null}
            today={today}
        />
    );

    return (
        <section aria-labelledby="recebimentos" className="admin-card mt-6 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="recebimentos" className="font-display text-lg font-medium">
                    Recebimentos
                </h2>
                {planButton}
            </div>

            {isNew ? (
                <p className="mt-2 text-sm text-admin-muted">Nenhum recebimento planejado</p>
            ) : (
                <>
                    <ul className="mt-3 divide-y divide-admin-line">
                        {rows.map((row) => {
                            const situation = situationOf(row, today);
                            const amount = row.receivedAmount ?? row.expectedAmount;
                            return (
                                <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm">
                                    <div className="min-w-0 flex-1 basis-52">
                                        <p className="wrap-break-word">{row.description}</p>
                                        <p className="text-xs text-admin-muted">
                                            <span
                                                className={
                                                    situation === "received"
                                                        ? "text-admin-success"
                                                        : situation === "overdue"
                                                          ? "text-red-300"
                                                          : undefined
                                                }
                                            >
                                                {situationLabel(row, today)}
                                            </span>
                                            {situation === "received" && row.method && ` · ${receiptMethodLabel[row.method]}`}
                                            {situation !== "received" &&
                                                row.expectedDate &&
                                                ` · ${formatDayMonth(row.expectedDate)}${row.expectedDate === proposal.liveAt ? " (site no ar)" : ""}`}
                                            {situation !== "received" &&
                                                row.lastChargedAt &&
                                                ` · Cobrado em ${formatDayMonth(row.lastChargedAt)}`}
                                        </p>
                                    </div>
                                    <span className="tabular-nums">{formatBRL(amount)}</span>
                                    <span className="flex items-center gap-2">
                                        {situation === "overdue" && (
                                            <ChargeLink
                                                overdue
                                                id={row.id}
                                                phone={client.phoneNumber}
                                                message={overdueMessage(greetingName(client), {
                                                    description: row.description,
                                                    amount: row.expectedAmount,
                                                    date: row.expectedDate!,
                                                    isPlan: false,
                                                    isProject: true,
                                                })}
                                            />
                                        )}
                                        {situation === "received" ? (
                                            <UndoReceiveButton id={row.id} />
                                        ) : (
                                            <ReceiveButton
                                                row={{
                                                    id: row.id,
                                                    description: row.description,
                                                    amount: row.expectedAmount,
                                                    date: row.expectedDate,
                                                }}
                                                subtitle={`${client.name} · ${row.description}`}
                                                today={today}
                                            />
                                        )}
                                    </span>
                                </li>
                            );
                        })}
                    </ul>
                    <p className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-t border-admin-line pt-3 text-sm tabular-nums">
                        <span>
                            Recebido {formatBRL(summary.received)} de {formatBRL(summary.total)}
                        </span>
                        {summary.missing > 0 ? (
                            <span className="text-dourado">falta {formatBRL(summary.missing)}</span>
                        ) : (
                            <span className="text-admin-success">tudo recebido</span>
                        )}
                    </p>
                </>
            )}
        </section>
    );
}
