import assert from "node:assert/strict";
import { test } from "node:test";
import { averageReceived, firstMonth, forecast, openTotals, realized } from "./summary.ts";

// Cenário da especificação, em 20/12.
const today = "2026-12-20";
const data = {
    received: [
        { receivedDate: "2026-12-14", receivedAmount: 26667, isPlan: false },
        { receivedDate: "2026-12-20", receivedAmount: 14730, isPlan: false },
    ],
    open: [
        { expectedDate: "2027-01-13", expectedAmount: 26667 },
        { expectedDate: "2027-02-12", expectedAmount: 26666 },
        { expectedDate: "2027-01-03", expectedAmount: 2990 },
        { expectedDate: "2027-02-03", expectedAmount: 2990 },
        { expectedDate: "2027-03-03", expectedAmount: 2990 },
        { expectedDate: null, expectedAmount: 74500 },
    ],
    expenses: [
        { date: "2026-12-01", amount: 4000 },
        ...["2026-12-05", "2027-01-05", "2027-02-05", "2027-03-05"].map((date) => ({ date, amount: 11500 })),
    ],
};

test("mês atual realizado", () => {
    assert.deepEqual(realized("2026-12", data, today), { received: 41397, spent: 15500, left: 25897, planShare: 0 });
    assert.equal(realized("2027-01", data, today).planShare, null);
    assert.deepEqual(openTotals(data.open, today), { thisMonth: 0, overdue: 0, undated: 74500 });
});

test("próximos 3 meses com acumulado", () => {
    assert.deepEqual(
        forecast(data, today).map((row) => [row.comesIn, row.goesOut, row.left, row.accumulated]),
        [
            [41397, 15500, 25897, 25897],
            [29657, 11500, 18157, 44054],
            [29656, 11500, 18156, 62210],
            [2990, 11500, -8510, 53700],
        ],
    );
});

test("atrasado fica só no mês atual; despesa prevista não é gasto", () => {
    const open = [{ expectedDate: "2026-12-03", expectedAmount: 2990 }];
    const late = { received: [], open, expenses: [{ date: "2027-01-31", amount: 500 }] };
    assert.equal(openTotals(open, "2027-01-10").overdue, 2990);
    assert.equal(forecast(late, "2027-01-10")[0].comesIn, 2990);
    assert.equal(realized("2027-01", late, "2027-01-10").spent, 0);
    assert.equal(forecast(late, "2027-01-10")[0].goesOut, 500);
});

test("primeiro mês com movimento", () => {
    assert.equal(firstMonth(data, today), "2026-12");
    assert.equal(firstMonth({ received: [], open: [], expenses: [{ date: "2026-10-02", amount: 1 }] }, today), "2026-10");
});

test("média recebida usa só meses completos", () => {
    const received = [
        { receivedDate: "2026-10-05", receivedAmount: 100000, isPlan: false },
        { receivedDate: "2026-11-05", receivedAmount: 30000, isPlan: false },
        { receivedDate: "2026-12-05", receivedAmount: 999999, isPlan: false },
    ];
    assert.deepEqual(averageReceived(received, "2026-10", today), { months: 2, value: 65000 });
    assert.deepEqual(averageReceived(received, "2026-01", today), { months: 3, value: 43333 });
    assert.equal(averageReceived(received, "2026-12", today), null);
});
