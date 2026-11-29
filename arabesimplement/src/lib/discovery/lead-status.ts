export const DISCOVERY_LEAD_STATUS_IDS = [
  "NOUVEAU",
  "A_RAPPELER",
  "CRENEAU_NON_CHOISI",
  "PAS_DE_REPONSE",
  "SOUHAITE_S_INSCRIRE",
  "INSCRIT",
  "SANS_SUITE",
] as const;

export type DiscoveryLeadStatusId =
  (typeof DISCOVERY_LEAD_STATUS_IDS)[number];

const LABELS: Record<DiscoveryLeadStatusId, string> = {
  NOUVEAU: "Nouveau",
  A_RAPPELER: "À rappeler",
  CRENEAU_NON_CHOISI: "N’a pas choisi son créneau",
  PAS_DE_REPONSE: "Pas de réponse",
  SOUHAITE_S_INSCRIRE: "Souhaite s’inscrire",
  INSCRIT: "S’est inscrit",
  SANS_SUITE: "Sans suite",
};

const BADGE_CLASS: Record<DiscoveryLeadStatusId, string> = {
  NOUVEAU: "bg-secondary text-secondary-foreground",
  A_RAPPELER: "bg-amber-100 text-amber-900",
  CRENEAU_NON_CHOISI: "bg-orange-100 text-orange-900",
  PAS_DE_REPONSE: "bg-slate-100 text-slate-700",
  SOUHAITE_S_INSCRIRE: "bg-sky-100 text-sky-900",
  INSCRIT: "bg-emerald-100 text-emerald-800",
  SANS_SUITE: "bg-gray-100 text-gray-600",
};

const CLOSED: ReadonlySet<DiscoveryLeadStatusId> = new Set([
  "INSCRIT",
  "SANS_SUITE",
]);

export function discoveryLeadStatusesInclude(
  value: string
): value is DiscoveryLeadStatusId {
  return (DISCOVERY_LEAD_STATUS_IDS as readonly string[]).includes(value);
}

export function discoveryLeadStatusLabel(id: string): string {
  if (!discoveryLeadStatusesInclude(id)) return id;
  return LABELS[id];
}

export function discoveryLeadStatusBadgeClass(id: string): string {
  if (!discoveryLeadStatusesInclude(id)) return "bg-gray-100 text-gray-600";
  return BADGE_CLASS[id];
}

export function discoveryLeadStatusIsOpen(id: string): boolean {
  return (
    discoveryLeadStatusesInclude(id) && !CLOSED.has(id)
  );
}

export const DISCOVERY_LEAD_STATUS_OPTIONS = DISCOVERY_LEAD_STATUS_IDS.map(
  (id) => ({ id, label: LABELS[id] })
);
