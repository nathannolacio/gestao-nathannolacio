import assert from "node:assert/strict";
import { test } from "node:test";
import { agreedTotal, receivedSummary, remainderDescription, situationLabel, suggestReceivables } from "./receivables.ts";

test("sugestão Pix: 1 linha de 90% na aprovação", () => {
    assert.deepEqual(suggestReceivables({ total: 49700, method: "pix", installments: null, approvedAt: "2026-11-25" }), [
        { description: "Pagamento à vista no Pix", amount: 44730, date: "2026-11-25" },
    ]);
    assert.equal(agreedTotal(49700, "pix"), 44730);
});

test("sugestão 50/50: saldo sem data, ou na data em que o site já está no ar", () => {
    const input = { total: 149000, method: "split", installments: null, approvedAt: "2026-12-01" } as const;
    assert.deepEqual(suggestReceivables(input).map((r) => [r.amount, r.date]), [[74500, "2026-12-01"], [74500, null]]);
    assert.equal(suggestReceivables({ ...input, liveAt: "2026-12-10" })[1].date, "2026-12-10");
});

test("sugestão cartão 3x: +30/60/90 dias e a última fecha o total", () => {
    const rows = suggestReceivables({ total: 80000, method: "card", installments: 3, approvedAt: "2026-11-14" });
    assert.deepEqual(rows.map((r) => [r.description, r.amount, r.date]), [
        ["Parcela 1/3", 26667, "2026-12-14"],
        ["Parcela 2/3", 26667, "2027-01-13"],
        ["Parcela 3/3", 26666, "2027-02-12"],
    ]);
});

test("sem forma de pagamento: 1 linha com o total, sem data", () => {
    const rows = suggestReceivables({ total: 1000, method: null, installments: null, approvedAt: "2026-11-14" });
    assert.deepEqual(rows.map((r) => [r.amount, r.date]), [[1000, null]]);
});

test("situação e resumo", () => {
    const open = (expectedDate: string | null) => ({ expectedDate, receivedDate: null });
    assert.equal(situationLabel(open("2026-12-10"), "2026-12-11"), "Atrasado há 1 dia");
    assert.equal(situationLabel(open("2026-12-11"), "2026-12-11"), "Vence hoje");
    assert.equal(situationLabel(open(null), "2026-12-11"), "Sem data");
    assert.deepEqual(
        receivedSummary([
            { expectedAmount: 30000, receivedAmount: 30000, receivedDate: "2026-11-25" },
            { expectedAmount: 14730, receivedAmount: null, receivedDate: null },
        ]),
        { received: 30000, missing: 14730, total: 44730 },
    );
    assert.equal(remainderDescription(remainderDescription("Saldo")), "Saldo (restante)");
});
