"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";

const tabs = [
    { href: "/financeiro", label: "Resumo" },
    { href: "/financeiro/receber", label: "A receber" },
    { href: "/financeiro/despesas", label: "Despesas" },
    { href: "/financeiro/planos", label: "Planos" },
    { href: "/financeiro/metas", label: "Metas" },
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
    const ref = useRef<HTMLElement>(null);

    // No celular as 5 abas não cabem: rola a fila (só ela, não a página) até a aba atual aparecer.
    useEffect(() => {
        const nav = ref.current;
        const tab = nav?.querySelector<HTMLElement>('[aria-current="page"]');
        if (nav && tab) nav.scrollLeft = tab.offsetLeft - (nav.clientWidth - tab.offsetWidth) / 2;
    }, [active]);

    return (
        <nav
            ref={ref}
            aria-label="Abas do Financeiro"
            className="relative -mx-4 mt-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0"
        >
            <div className="inline-flex gap-1 rounded-full border border-white/[0.08] bg-white/[0.03] p-1">
                {tabs.map((tab) => {
                    // A aba continua acesa nas telas de dentro (ex.: /despesas/repetem); o Resumo é a raiz, então é exato.
                    const current = tab.href === active || (tab.href !== "/financeiro" && !!active?.startsWith(tab.href));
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
