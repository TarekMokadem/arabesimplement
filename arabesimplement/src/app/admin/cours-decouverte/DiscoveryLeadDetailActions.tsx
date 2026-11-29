"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteDiscoveryLead } from "@/app/admin/cours-decouverte/actions";
import { DiscoveryLeadStatusSelect } from "@/app/admin/cours-decouverte/DiscoveryLeadStatusSelect";
import type { DiscoveryLeadStatusId } from "@/lib/discovery/lead-status";

export function DiscoveryLeadDetailActions({
  leadId,
  fullName,
  statut,
}: {
  leadId: string;
  fullName: string;
  statut: DiscoveryLeadStatusId;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const remove = () => {
    if (!window.confirm(`Supprimer la demande de ${fullName} ?`)) return;
    startTransition(async () => {
      const r = await deleteDiscoveryLead(leadId);
      if (r.success) {
        toast.success("Demande retirée.");
        router.push("/admin/cours-decouverte");
        router.refresh();
      } else {
        toast.error(r.error);
      }
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <DiscoveryLeadStatusSelect leadId={leadId} statut={statut} />
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="text-red-600 border-red-200"
        disabled={pending}
        onClick={remove}
      >
        <Trash2 className="h-4 w-4 mr-2" />
        Supprimer
      </Button>
    </div>
  );
}
