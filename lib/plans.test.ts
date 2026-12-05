import assert from "node:assert/strict";
import { test } from "node:test";
import {
    editOpenDue, needsCourtesyNotice, planDates, plannedDues, planStatus, priceOn, withPrice, type PlanPrice,
} from "./plans.ts";

const price = (value: number): PlanPrice[] => [{ from: "2026-01-01", value }];
const dates = (liveAt: string, today: string) =>
    plannedDues({ ...planDates(liveAt), prices: price(2990) }, today).map((due) => due.date);

test("no ar 2/12: cortesia até 2/1 e mensalidades 3/1, 3/2 e 3/3", () => {
    assert.deepEqual(planDates("2026-12-02"), {
        courtesyEndsAt: "2027-01-02", billingStartsAt: "2027-01-03", dueDay: 3,
    });
    assert.deepEqual(dates("2026-12-02", "2026-12-03"), ["2027-01-03", "2027-02-03", "2027-03-03"]);
});

test("meses curtos: 31/1 cobra todo dia 1; 29/12 cobra dia 30 (28/2 em fevereiro)", () => {
    assert.deepEqual(planDates("2027-01-31"), {
        courtesyEndsAt: "2027-02-28", billingStartsAt: "2027-03-01", dueDay: 1,
    });
    assert.deepEqual(dates("2026-12-29", "2026-12-29"), ["2027-01-30", "2027-02-28", "2027-03-30"]);
});

test("data antiga: cortesia terminada gera as vencidas também", () => {
    assert.deepEqual(dates("2026-10-20", "2026-12-03"), [
        "2026-11-21", "2026-12-21", "2027-01-21", "2027-02-21", "2027-03-21",
    ]);
});

test("completar o horizonte só cria os meses que faltam; plano de R$ 0 não gera nada", () => {
    const plan = { ...planDates("2026-12-02"), prices: price(2990) };
    assert.deepEqual(plannedDues(plan, "2027-01-05", "2027-03").map((d) => d.date), ["2027-04-03"]);
    assert.deepEqual(plannedDues({ ...plan, prices: price(0) }, "2026-12-03"), []);
});

test("status e aviso: 24/12 avisa, 23/12 não; 3/1 vira Ativo", () => {
    const plan = { billingStartsAt: "2027-01-03", cancelledAt: null, courtesyNoticeAt: null, prices: price(2990) };
    assert.equal(needsCourtesyNotice(plan, "2026-12-23"), false);
    assert.equal(needsCourtesyNotice(plan, "2026-12-24"), true);
    assert.equal(needsCourtesyNotice({ ...plan, courtesyNoticeAt: "2026-12-24" }, "2026-12-24"), false);
    assert.equal(planStatus(plan, "2027-01-02"), "courtesy");
    assert.equal(planStatus(plan, "2027-01-03"), "active");
    assert.equal(needsCourtesyNotice(plan, "2027-01-03"), false);
    assert.equal(planStatus({ ...plan, cancelledAt: "2027-01-01" }, "2027-01-03"), "cancelled");
});

test("reajuste a partir de 3/2 não muda 3/1", () => {
    const prices = withPrice(price(2990), { from: "2027-02-03", value: 3490 });
    assert.equal(priceOn(prices, "2027-01-03"), 2990);
    assert.equal(priceOn(prices, "2027-02-03"), 3490);
    // Novo reajuste antes do que estava marcado substitui o marcado.
    assert.deepEqual(withPrice(prices, { from: "2027-01-15", value: 3990 }).map((p) => p.value), [2990, 3990]);

    const limits = { today: "2026-12-03", billingStartsAt: "2027-01-03" };
    const change = { value: 3490, from: "2027-02-03", dueDay: null };
    assert.equal(editOpenDue({ date: "2027-01-03", value: 2990 }, change, limits).value, 2990);
    assert.equal(editOpenDue({ date: "2027-02-03", value: 2990 }, change, limits).value, 3490);
});

test("dia novo move as próximas, sem cair no passado nem na cortesia", () => {
    const limits = { today: "2027-01-10", billingStartsAt: "2027-01-03" };
    const change = { value: 2990, from: "2027-01-01", dueDay: 5 };
    const move = (date: string) => editOpenDue({ date, value: 2990 }, change, limits).date;
    assert.equal(move("2027-01-03"), "2027-01-03"); // atrasada não se move
    assert.equal(move("2027-01-20"), "2027-01-20"); // 5/1 já passou
    assert.equal(move("2027-02-20"), "2027-02-05");
});
