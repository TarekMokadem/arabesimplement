"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  DISCOVERY_LEAD_STATUS_OPTIONS,
  type DiscoveryLeadStatusId,
} from "@/lib/discovery/lead-status";
import { setDiscoveryLeadStatus } from "@/app/admin/cours-decouverte/actions";

const selectClass =
  "h-8 max-w-full rounded-lg border border-input bg-white px-2 text-xs sm:text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export function DiscoveryLeadStatusSelect({
  leadId,
  statut,
  className,
  size = "default",
}: {
  leadId: string;
  statut: DiscoveryLeadStatusId;
  className?: string;
  size?: "default" | "compact";
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const change = (next: string) => {
    if (next === statut) return;
    startTransition(async () => {
      const r = await setDiscoveryLeadStatus(leadId, next);
      if (r.success) {
        toast.success("Statut mis à jour.");
        router.refresh();
      } else {
        toast.error(r.error);
      }
    });
  };

  return (
    <select
      aria-label="Statut du prospect"
      className={cn(
        selectClass,
        size === "compact" ? "w-[11.5rem]" : "w-full min-w-[12rem]",
        className
      )}
      value={statut}
      disabled={pending}
      onChange={(e) => change(e.target.value)}
      onClick={(e) => e.stopPropagation()}
    >
      {DISCOVERY_LEAD_STATUS_OPTIONS.map((option) => (
        <option key={option.id} value={option.id}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
