import assert from "node:assert/strict";
import { test } from "node:test";
import {
    capacityOf,
    defaultSettings,
    goalOutcome,
    goalReached,
    hoursAndMinutes,
    hoursDecimal,
    minutesToInput,
    missingLabel,
    parseHours,
    suggestGoal,
    suggestionOrigin,
} from "./goals.ts";

const plain = (text: string) => text.replace(/\s/g, " ");

test("horas em texto ↔ minutos", () => {
    assert.equal(parseHours("7,5"), 450);
    assert.equal(parseHours("1.2"), 72);
    assert.equal(parseHours("7,25"), null);
    assert.equal(parseHours("abc"), null);
    assert.equal(minutesToInput(72), "1,2");
    assert.equal(hoursAndMinutes(510), "8 h 30 min");
    assert.equal(hoursAndMinutes(600), "10 h");
    assert.equal(hoursDecimal(510), "8,5 h");
});

test("capacidade padrão, com mais horas e com projetos medidos", () => {
    const base = capacityOf(defaultSettings, 1, []);
    assert.equal(hoursDecimal(base.paidMinutes), "34,64 h");
    assert.equal(hoursDecimal(base.freeMinutes), "33,44 h");
    assert.equal(base.projects, 3);
    assert.equal(capacityOf({ ...defaultSettings, weeklyMinutes: 1200 }, 1, []).projects, 4);
    const measured = capacityOf(defaultSettings, 1, [600, 420]);
    assert.equal(measured.projectMinutes, 510);
    assert.equal(measured.projects, 3);
    assert.equal(capacityOf(defaultSettings, 50, []).projects, 1);
});

test("sugestão: um a mais, ou 20% de ticket no limite", () => {
    assert.deepEqual(suggestGoal({ projects: 2, value: 124730 }, 3), { projects: 3, value: 187095, atLimit: false });
    assert.deepEqual(suggestGoal({ projects: 3, value: 180000 }, 3), { projects: 3, value: 216000, atLimit: true });
    assert.deepEqual(suggestGoal({ projects: 0, value: 0 }, 3), { projects: 1, value: null, atLimit: false });
    assert.equal(
        plain(suggestionOrigin("2026-11", { projects: 2, value: 124730 }, 3)),
        "Sugerida: novembro fechou 2 projetos (+1) · ticket médio de novembro R$ 623,65",
    );
});

test("o que falta e o resultado", () => {
    const goal = { projects: 3, value: 187095 };
    assert.equal(
        plain(missingLabel(goal, { projects: 1, value: 44730 }, 29)),
        "Faltam 2 projetos e R$ 1.423,65 em 29 dias.",
    );
    assert.equal(plain(missingLabel(goal, { projects: 4, value: 187000 }, 1)), "Falta R$ 0,95 em 1 dia.");
    assert.equal(goalReached({ projects: 1, value: null }, { projects: 1, value: 0 }), true);
    assert.equal(goalOutcome(goal, { projects: 3, value: 187095 }), "both");
    assert.equal(goalOutcome(goal, { projects: 3, value: 1 }), "one");
    assert.equal(goalOutcome(goal, { projects: 0, value: 0 }), "none");
});
