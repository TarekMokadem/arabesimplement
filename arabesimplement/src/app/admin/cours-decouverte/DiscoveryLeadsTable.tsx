"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/utils";
import { deleteDiscoveryLead } from "@/app/admin/cours-decouverte/actions";
import { DiscoveryLeadStatusSelect } from "@/app/admin/cours-decouverte/DiscoveryLeadStatusSelect";
import type { DiscoveryLeadStatusId } from "@/lib/discovery/lead-status";
import {
  INBOX_FILTER_OPTIONS,
  INBOX_SORT_OPTIONS,
  compareInboxLeads,
  inboxFilterIsActive,
  leadMatchesInboxFilters,
  toggleInboxFilter,
  type InboxFilterId,
  type InboxSortId,
} from "@/lib/discovery/lead-inbox";

export type DiscoveryLeadHistoryRow = {
  id: string;
  fullName: string;
  email: string;
  whatsapp: string;
  pays: string;
  niveauLabel: string;
  hasCalendly: boolean;
  statut: DiscoveryLeadStatusId;
  dateLabel: string;
  createdAtMs: number;
};

const sortSelectClass =
  "h-8 rounded-lg border border-input bg-white px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export function DiscoveryLeadsTable({
  leads,
}: {
  leads: DiscoveryLeadHistoryRow[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<InboxFilterId[]>(["OPEN"]);
  const [sort, setSort] = useState<InboxSortId>("DATE_DESC");
  const [pending, startTransition] = useTransition();

  const visible = useMemo(() => {
    return leads
      .filter((l) => leadMatchesInboxFilters(l, selected))
      .sort((a, b) => compareInboxLeads(a, b, sort));
  }, [leads, selected, sort]);

  const countFor = (id: InboxFilterId): number => {
    if (id === "ALL") return leads.length;
    return leads.filter((l) => leadMatchesInboxFilters(l, [id])).length;
  };

  const remove = (id: string, name: string) => {
    if (!window.confirm(`Supprimer la demande de ${name} ?`)) return;
    startTransition(async () => {
      const r = await deleteDiscoveryLead(id);
      if (r.success) {
        toast.success("Demande retirée.");
        router.refresh();
      } else {
        toast.error(r.error);
      }
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {INBOX_FILTER_OPTIONS.map((f) => {
            const active = inboxFilterIsActive(selected, f.id);
            return (
              <Button
                key={f.id}
                type="button"
                size="sm"
                variant={active ? "secondary" : "outline"}
                aria-pressed={active}
                onClick={() => setSelected((prev) => toggleInboxFilter(prev, f.id))}
              >
                {f.label}
                <span className="ml-1.5 text-xs opacity-70">{countFor(f.id)}</span>
              </Button>
            );
          })}
        </div>
        <label className="flex items-center gap-2 shrink-0 text-sm text-gray-600">
          <span className="whitespace-nowrap">Trier par</span>
          <select
            className={sortSelectClass}
            value={sort}
            onChange={(e) => setSort(e.target.value as InboxSortId)}
            aria-label="Trier les demandes"
          >
            {INBOX_SORT_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <Card className="bg-white">
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full min-w-[860px]">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left p-4 font-medium text-gray-600">
                  Date
                </th>
                <th className="text-left p-4 font-medium text-gray-600">
                  Élève
                </th>
                <th className="text-left p-4 font-medium text-gray-600">
                  Contact
                </th>
                <th className="text-left p-4 font-medium text-gray-600">Pays</th>
                <th className="text-left p-4 font-medium text-gray-600">
                  Niveau
                </th>
                <th className="text-left p-4 font-medium text-gray-600">
                  Créneau
                </th>
                <th className="text-left p-4 font-medium text-gray-600">
                  Statut
                </th>
                <th className="text-left p-4 font-medium text-gray-600">
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="p-8 text-center text-gray-500 text-sm"
                  >
                    Aucune demande dans ce filtre.
                  </td>
                </tr>
              ) : (
                visible.map((lead) => (
                  <tr key={lead.id} className="border-b hover:bg-gray-50">
                    <td className="p-4 text-gray-500 whitespace-nowrap">
                      {lead.dateLabel}
                    </td>
                    <td className="p-4">
                      <Link
                        href={`/admin/cours-decouverte/${lead.id}`}
                        className="text-primary hover:text-secondary hover:underline font-medium"
                      >
                        {lead.fullName}
                      </Link>
                    </td>
                    <td className="p-4 text-sm text-gray-600">
                      <p>{lead.email}</p>
                      <p className="text-xs text-gray-500">{lead.whatsapp}</p>
                    </td>
                    <td className="p-4 text-gray-600">{lead.pays}</td>
                    <td className="p-4 text-gray-600 text-sm max-w-[220px]">
                      {lead.niveauLabel}
                    </td>
                    <td className="p-4">
                      {lead.hasCalendly ? (
                        <Badge className="bg-emerald-100 text-emerald-800">
                          Réservé
                        </Badge>
                      ) : (
                        <span className="text-gray-400 text-sm">—</span>
                      )}
                    </td>
                    <td className="p-4">
                      <DiscoveryLeadStatusSelect
                        leadId={lead.id}
                        statut={lead.statut}
                        size="compact"
                      />
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-1">
                        <Link
                          href={`/admin/cours-decouverte/${lead.id}`}
                          className={cn(
                            buttonVariants({ variant: "ghost", size: "icon-sm" })
                          )}
                          aria-label={`Détail de ${lead.fullName}`}
                        >
                          <Eye className="h-4 w-4" />
                        </Link>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="text-red-600 hover:text-red-700 hover:bg-red-50"
                          disabled={pending}
                          aria-label={`Supprimer ${lead.fullName}`}
                          onClick={() => remove(lead.id, lead.fullName)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
