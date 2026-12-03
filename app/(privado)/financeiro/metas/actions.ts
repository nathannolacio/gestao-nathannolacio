"use server";

import { db } from "@/db";
import { financeSettings, monthlyGoals } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { monthOf } from "@/lib/dates";
import { FinanceError, invalid, runFinance } from "@/lib/finance-action";
import { defaultSettings } from "@/lib/goals";
import { todayInSaoPaulo } from "@/lib/leads";
import { capacitySchema, goalSchema, longTermGoalSchema } from "@/lib/schemas/goal";

// Só a meta do mês atual é editável: as dos meses fechados são histórico.
export async function saveGoal(input: unknown) {
    await requireUser();
    const result = goalSchema.safeParse(input);
    if (!result.success) return invalid(result.error);
    const { month, projects, value } = result.data;

    return runFinance(async () => {
        if (month !== monthOf(todayInSaoPaulo())) {
            throw new FinanceError("O mês virou. Atualize a tela para editar a meta nova.");
        }
        await db
            .insert(monthlyGoals)
            .values({ month, projects, value })
            .onConflictDoUpdate({ target: monthlyGoals.month, set: { projects, value, updatedAt: new Date() } });
    });
}

// Grava só os campos enviados na linha única de configurações, criando-a com os padrões na primeira vez.
async function saveSettings(values: Partial<typeof defaultSettings>) {
    await db
        .insert(financeSettings)
        .values({ id: 1, ...defaultSettings, ...values })
        .onConflictDoUpdate({ target: financeSettings.id, set: { ...values, updatedAt: new Date() } });
}

export async function saveCapacity(input: unknown) {
    await requireUser();
    const result = capacitySchema.safeParse(input);
    if (!result.success) return invalid(result.error);
    const { weeklyHours, paidPercent, projectHours, planHours } = result.data;

    return runFinance(() =>
        saveSettings({ weeklyMinutes: weeklyHours, paidPercent, projectMinutes: projectHours, planMinutes: planHours }),
    );
}

export async function saveLongTermGoal(input: unknown) {
    await requireUser();
    const result = longTermGoalSchema.safeParse(input);
    if (!result.success) return invalid(result.error);

    return runFinance(() => saveSettings({ longTermGoal: result.data.value }));
}
