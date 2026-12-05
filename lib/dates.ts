// Datas do módulo financeiro. Tudo em texto "AAAA-MM-DD" (dia em São Paulo, sem hora) e meses em "AAAA-MM":
// é o formato da coluna `date` do Postgres, compara com < e > como texto e não escorrega de dia por fuso.
import * as z from "zod";
import { addDays } from "./leads.ts";

// "2026-12-03" → "2026-12".
export function monthOf(isoDate: string) {
    return isoDate.slice(0, 7);
}

// "2026-12" + 1 → "2027-01" (n pode ser negativo).
export function addMonths(month: string, n: number) {
    const [year, m] = month.split("-").map(Number);
    const index = year * 12 + (m - 1) + n;
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

export function lastDayOfMonth(month: string) {
    return addDays(`${addMonths(month, 1)}-01`, -1);
}

// Dia `day` do mês, limitado ao último dia: (2027-02, 31) → 2027-02-28.
export function dateInMonth(month: string, day: number) {
    const last = lastDayOfMonth(month);
    const wanted = `${month}-${String(day).padStart(2, "0")}`;
    return wanted > last ? last : wanted;
}

export function dayOf(isoDate: string) {
    return Number(isoDate.slice(8, 10));
}

// "2027-01-02" → "2/1".
export function formatDayMonth(isoDate: string) {
    const [, month, day] = isoDate.split("-").map(Number);
    return `${day}/${month}`;
}

const monthNames = [
    "janeiro", "fevereiro", "março", "abril", "maio", "junho",
    "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

// "2026-12" → "dezembro".
export function monthName(month: string) {
    return monthNames[Number(month.slice(5, 7)) - 1];
}

// "2026-12" → "dezembro de 2026".
export function monthLabel(month: string) {
    return `${monthName(month)} de ${month.slice(0, 4)}`;
}

export function capitalize(text: string) {
    return text.charAt(0).toUpperCase() + text.slice(1);
}

export function pluralDays(days: number) {
    return `${days} ${days === 1 ? "dia" : "dias"}`;
}

// Mês que vem na URL (?mes=2026-12).
export const monthSchema = z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/);

// Data vinda do navegador: formato e dia existente (z.iso.date recusa 2026-02-30) e faixa que faz sentido.
export const isoDateSchema = z.iso
    .date({ error: "Data inválida." })
    .refine((date) => date >= "2020-01-01" && date <= "2100-12-31", { error: "Data inválida." });
