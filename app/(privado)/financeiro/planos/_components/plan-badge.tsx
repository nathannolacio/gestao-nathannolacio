import type { ReactNode } from "react";
import { planStatusLabel, type PlanStatus } from "@/lib/plans";

const tone: Record<PlanStatus, string> = {
    courtesy: "border-dourado/50 text-dourado",
    active: "border-admin-success/50 text-admin-success",
    cancelled: "border-admin-line text-admin-muted",
};

export function PlanBadge({ status, children }: { status: PlanStatus; children?: ReactNode }) {
    return (
        <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs whitespace-nowrap ${tone[status]}`}>
            {children ?? planStatusLabel[status]}
        </span>
    );
}
