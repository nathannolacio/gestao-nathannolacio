import { redirect } from "next/navigation";

// Enquanto não existe o Resumo, o Financeiro abre no que falta receber.
export default function Financeiro() {
    redirect("/financeiro/receber");
}
