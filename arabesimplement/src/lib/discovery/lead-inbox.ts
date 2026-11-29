import {
  DISCOVERY_LEAD_STATUS_IDS,
  DISCOVERY_LEAD_STATUS_OPTIONS,
  discoveryLeadStatusIsOpen,
  type DiscoveryLeadStatusId,
} from "@/lib/discovery/lead-status";

export const INBOX_FILTER_IDS = [
  "ALL",
  "OPEN",
  ...DISCOVERY_LEAD_STATUS_IDS,
  "SLOT",
  "NOSLOT",
] as const;

export type InboxFilterId = (typeof INBOX_FILTER_IDS)[number];

export const INBOX_FILTER_OPTIONS: { id: InboxFilterId; label: string }[] = [
  { id: "ALL", label: "Tous" },
  { id: "OPEN", label: "En cours" },
  ...DISCOVERY_LEAD_STATUS_OPTIONS,
  { id: "SLOT", label: "Créneau Calendly" },
  { id: "NOSLOT", label: "Sans Calendly" },
];

type InboxFilterWithoutAll = Exclude<InboxFilterId, "ALL">;

const OPPOSITES: Record<
  InboxFilterWithoutAll,
  readonly InboxFilterWithoutAll[]
> = {
  OPEN: ["INSCRIT", "SANS_SUITE"],
  NOUVEAU: [],
  A_RAPPELER: [],
  CRENEAU_NON_CHOISI: [],
  PAS_DE_REPONSE: [],
  SOUHAITE_S_INSCRIRE: [],
  INSCRIT: ["OPEN"],
  SANS_SUITE: ["OPEN"],
  SLOT: ["NOSLOT"],
  NOSLOT: ["SLOT"],
};

const STATUS_FILTERS = new Set<InboxFilterId>([
  "OPEN",
  ...DISCOVERY_LEAD_STATUS_IDS,
]);

export const INBOX_SORT_IDS = [
  "DATE_DESC",
  "DATE_ASC",
  "NAME_ASC",
  "NAME_DESC",
  "PAYS_ASC",
  "STATUS_ASC",
  "SLOT_FIRST",
  "NOSLOT_FIRST",
] as const;

export type InboxSortId = (typeof INBOX_SORT_IDS)[number];

export const INBOX_SORT_OPTIONS: { id: InboxSortId; label: string }[] = [
  { id: "DATE_DESC", label: "Plus récent" },
  { id: "DATE_ASC", label: "Plus ancien" },
  { id: "NAME_ASC", label: "Nom A → Z" },
  { id: "NAME_DESC", label: "Nom Z → A" },
  { id: "PAYS_ASC", label: "Pays" },
  { id: "STATUS_ASC", label: "Statut (pipeline)" },
  { id: "SLOT_FIRST", label: "Créneau Calendly d’abord" },
  { id: "NOSLOT_FIRST", label: "Sans Calendly d’abord" },
];

export type InboxLead = {
  fullName: string;
  pays: string;
  hasCalendly: boolean;
  statut: DiscoveryLeadStatusId;
  createdAtMs: number;
};

function inboxFiltersInclude(value: string): value is InboxFilterId {
  return (INBOX_FILTER_IDS as readonly string[]).includes(value);
}

function matchesOne(lead: InboxLead, filter: InboxFilterId): boolean {
  switch (filter) {
    case "ALL":
      return true;
    case "OPEN":
      return discoveryLeadStatusIsOpen(lead.statut);
    case "SLOT":
      return lead.hasCalendly;
    case "NOSLOT":
      return !lead.hasCalendly;
    default:
      return lead.statut === filter;
  }
}

/** « Tous » = aucun filtre. Un clic sur Tous vide la sélection. */
export function toggleInboxFilter(
  selected: readonly InboxFilterId[],
  clicked: InboxFilterId
): InboxFilterId[] {
  if (clicked === "ALL") return [];
  const next = new Set<InboxFilterWithoutAll>(
    selected.filter((id): id is InboxFilterWithoutAll => id !== "ALL")
  );
  if (next.has(clicked)) {
    next.delete(clicked);
    return [...next];
  }
  next.add(clicked);
  for (const opposite of OPPOSITES[clicked]) {
    next.delete(opposite);
  }
  return [...next];
}

export function inboxFilterIsActive(
  selected: readonly InboxFilterId[],
  id: InboxFilterId
): boolean {
  if (id === "ALL") return selected.length === 0;
  return selected.includes(id);
}

/**
 * Statuts (dont « En cours ») en OU entre eux, créneau Calendly en ET.
 */
export function leadMatchesInboxFilters(
  lead: InboxLead,
  selected: readonly InboxFilterId[]
): boolean {
  const filters = selected.filter(
    (id) => id !== "ALL" && inboxFiltersInclude(id)
  );
  if (filters.length === 0) return true;

  const status = filters.filter((id) => STATUS_FILTERS.has(id));
  const slots = filters.filter((id) => id === "SLOT" || id === "NOSLOT");

  const statusOk =
    status.length === 0 || status.some((id) => matchesOne(lead, id));
  const slotOk =
    slots.length === 0 || slots.some((id) => matchesOne(lead, id));
  return statusOk && slotOk;
}

function compareFr(a: string, b: string): number {
  return a.localeCompare(b, "fr", { sensitivity: "base" });
}

const STATUS_ORDER = new Map(
  DISCOVERY_LEAD_STATUS_IDS.map((id, index) => [id, index])
);

export function compareInboxLeads(
  a: InboxLead,
  b: InboxLead,
  sort: InboxSortId
): number {
  switch (sort) {
    case "DATE_ASC":
      return a.createdAtMs - b.createdAtMs;
    case "NAME_ASC":
      return compareFr(a.fullName, b.fullName);
    case "NAME_DESC":
      return compareFr(b.fullName, a.fullName);
    case "PAYS_ASC": {
      const pays = compareFr(a.pays, b.pays);
      return pays !== 0 ? pays : b.createdAtMs - a.createdAtMs;
    }
    case "STATUS_ASC": {
      const order =
        (STATUS_ORDER.get(a.statut) ?? 0) - (STATUS_ORDER.get(b.statut) ?? 0);
      return order !== 0 ? order : b.createdAtMs - a.createdAtMs;
    }
    case "SLOT_FIRST": {
      const slot = Number(b.hasCalendly) - Number(a.hasCalendly);
      return slot !== 0 ? slot : b.createdAtMs - a.createdAtMs;
    }
    case "NOSLOT_FIRST": {
      const slot = Number(a.hasCalendly) - Number(b.hasCalendly);
      return slot !== 0 ? slot : b.createdAtMs - a.createdAtMs;
    }
    default:
      return b.createdAtMs - a.createdAtMs;
  }
}
