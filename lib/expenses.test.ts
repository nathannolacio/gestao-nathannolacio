import assert from "node:assert/strict";
import { test } from "node:test";
import {
    byCategory,
    expenseTotals,
    frequencyLabel,
    missingOccurrences,
    nextOccurrence,
    occurrenceDate,
    repeatPreview,
    scopeHint,
} from "./expenses.ts";

const today = "2026-12-03";
const monthly = { frequency: "monthly", anchorDate: "2026-12-05", anchorOccurrence: 1, occurrences: null, generated: 0 } as const;
const yearly = { ...monthly, frequency: "yearly", anchorDate: "2026-12-01" } as const;
const dates = (rule: Parameters<typeof missingOccurrences>[0]) => missingOccurrences(rule, today).map((row) => row.date);

test("mensal sem fim vai até o fim do 3º mês seguinte", () => {
    assert.deepEqual(dates(monthly), ["2026-12-05", "2027-01-05", "2027-02-05", "2027-03-05"]);
    assert.deepEqual(dates({ ...monthly, generated: 4 }), []);
});

test("N vezes conta a primeira e é criada inteira", () => {
    assert.deepEqual(dates({ ...monthly, anchorDate: "2026-12-10", occurrences: 3 }), ["2026-12-10", "2027-01-10", "2027-02-10"]);
});

test("anual: só a deste ano é criada e a próxima é calculada", () => {
    assert.deepEqual(dates(yearly), ["2026-12-01"]);
    const next = nextOccurrence({ ...yearly, generated: 1 }, [{ occurrence: 1, date: "2026-12-01" }], today);
    assert.deepEqual(next, { occurrence: 2, date: "2027-12-01" });
});

test("dia que não existe no mês vira o último, sem escorregar", () => {
    const rule = { frequency: "monthly", anchorDate: "2027-01-31", anchorOccurrence: 1 } as const;
    assert.equal(occurrenceDate(rule, 2), "2027-02-28");
    assert.equal(occurrenceDate(rule, 3), "2027-03-31");
    assert.equal(occurrenceDate({ ...rule, frequency: "yearly", anchorDate: "2028-02-29" }, 2), "2029-02-28");
});

test("âncora no meio da regra conta para os dois lados", () => {
    const rule = { frequency: "monthly", anchorDate: "2027-02-10", anchorOccurrence: 3 } as const;
    assert.equal(occurrenceDate(rule, 1), "2026-12-10");
    assert.equal(occurrenceDate(rule, 4), "2027-03-10");
});

test("encerrada não tem próxima", () => {
    assert.equal(nextOccurrence({ ...monthly, occurrences: 1, generated: 4 }, [{ occurrence: 1, date: "2026-12-01" }], today), null);
});

test("textos", () => {
    assert.equal(frequencyLabel(monthly, today), "Todo mês, dia 5 · sem fim");
    assert.equal(frequencyLabel(yearly, today), "Todo ano, 1/12 · sem fim");
    assert.equal(
        repeatPreview({ amount: 11500, date: "2026-12-05", frequency: "monthly", occurrences: null }, today).replace(/\s/g, " "),
        "↻ Todo dia 5, R$ 115,00, sem fim",
    );
    assert.equal(
        scopeHint("one", { date: "2027-01-05", amount: 12100, seriesAmount: 11500, frequency: "monthly", hasNext: true }).replace(/\s/g, " "),
        "Janeiro fica R$ 121,00; fevereiro continua R$ 115,00",
    );
});

test("totais e categorias do mês", () => {
    const rows = [
        { amount: 4000, date: "2026-12-01", category: "hosting" },
        { amount: 11500, date: "2026-12-05", category: "hosting" },
    ] as const;
    assert.deepEqual(expenseTotals([...rows], today), { total: 15500, paid: 4000, planned: 11500 });
    assert.deepEqual(byCategory([...rows]), [{ category: "hosting", total: 15500 }]);
});
