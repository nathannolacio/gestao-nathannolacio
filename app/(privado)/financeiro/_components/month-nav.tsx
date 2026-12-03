import Link from "next/link";
import { monthLabel } from "@/lib/dates";

const arrow =
    "grid size-9 place-items-center rounded-full border border-white/10 bg-white/[0.05] text-lg leading-none transition-colors duration-150";

// ‹ dezembro de 2026 ›. Sem endereço, a seta fica apagada (não há mês para lá).
export function MonthNav({ month, prevHref, nextHref }: { month: string; prevHref: string | null; nextHref: string | null }) {
    return (
        <nav aria-label="Mês" className="flex items-center gap-3">
            <Arrow href={prevHref} label="Mês anterior">
                ‹
            </Arrow>
            <span className="min-w-36 text-center text-sm font-medium" aria-live="polite">
                {monthLabel(month)}
            </span>
            <Arrow href={nextHref} label="Próximo mês">
                ›
            </Arrow>
        </nav>
    );
}

function Arrow({ href, label, children }: { href: string | null; label: string; children: string }) {
    if (!href) {
        return (
            <span aria-hidden="true" className={`${arrow} opacity-30`}>
                {children}
            </span>
        );
    }
    return (
        <Link href={href} aria-label={label} scroll={false} className={`${arrow} hover:border-dourado/60`}>
            <span aria-hidden="true">{children}</span>
        </Link>
    );
}
