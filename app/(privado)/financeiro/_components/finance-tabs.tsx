"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

const tabs = [
    { href: "/financeiro/receber", label: "A receber" },
    { href: "/financeiro/despesas", label: "Despesas" },
    { href: "/financeiro/planos", label: "Planos" },
];

// Abas do Financeiro. No celular a fila rola de lado sem rolar a página. O pathname fica dentro de <Suspense>
// pelo mesmo motivo do NavLink (cacheComponents).
export function FinanceTabs() {
    return (
        <Suspense fallback={<Tabs active={null} />}>
            <ActiveTabs />
        </Suspense>
    );
}

function ActiveTabs() {
    return <Tabs active={usePathname()} />;
}

function Tabs({ active }: { active: string | null }) {
    return (
        <nav
            aria-label="Abas do Financeiro"
            className="-mx-4 mt-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0"
        >
            <div className="inline-flex gap-1 rounded-full border border-white/[0.08] bg-white/[0.03] p-1">
                {tabs.map((tab) => {
                    // startsWith: a aba continua acesa nas telas de dentro (ex.: /despesas/repetem).
                    const current = active?.startsWith(tab.href) ?? false;
                    return (
                        <Link
                            key={tab.href}
                            href={tab.href}
                            aria-current={current ? "page" : undefined}
                            className={`rounded-full px-4 py-1.5 text-sm whitespace-nowrap transition-colors duration-150 ${
                                current
                                    ? "bg-gradient-to-b from-[#d4b37a]/35 to-dourado/25 text-[#f6e7c8]"
                                    : "text-admin-muted hover:text-admin-text"
                            }`}
                        >
                            {tab.label}
                        </Link>
                    );
                })}
            </div>
        </nav>
    );
}
