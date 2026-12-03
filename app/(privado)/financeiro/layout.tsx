import type { ReactNode } from "react";
import { PageHeader } from "../_components/page-header";
import { FinanceTabs } from "./_components/finance-tabs";

// Título e abas comuns a todas as telas do Financeiro.
export default function FinanceiroLayout({ children }: { children: ReactNode }) {
    return (
        <>
            <PageHeader title="Financeiro" description="O que entra, o que sai e os planos mensais." />
            <FinanceTabs />
            {children}
        </>
    );
}
