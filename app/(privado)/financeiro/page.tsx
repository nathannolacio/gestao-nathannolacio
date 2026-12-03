import { redirect } from "next/navigation";

// Por enquanto a única aba é a de Planos.
export default function Financeiro() {
    redirect("/financeiro/planos");
}
