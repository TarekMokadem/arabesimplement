export const STUDENT_FOLLOW_UP_IDS = [
  "A_CLASSER",
  "EN_ATTENTE_CLASSE",
  "CONTINUE",
  "PAIEMENT_A_RENOUVELER",
  "PROBLEME",
  "A_RECONTACTER",
  "SOUHAITE_ARRETER",
] as const;

export type StudentFollowUpId = (typeof STUDENT_FOLLOW_UP_IDS)[number];

const LABELS: Record<StudentFollowUpId, string> = {
  A_CLASSER: "À classer",
  EN_ATTENTE_CLASSE: "Payé, en attente de classe",
  CONTINUE: "Souhaite continuer",
  PAIEMENT_A_RENOUVELER: "Paiement à renouveler",
  PROBLEME: "Problème à régler",
  A_RECONTACTER: "À recontacter plus tard",
  SOUHAITE_ARRETER: "Souhaite arrêter",
};

const BADGE_CLASS: Record<StudentFollowUpId, string> = {
  A_CLASSER: "bg-secondary text-secondary-foreground",
  EN_ATTENTE_CLASSE: "bg-sky-100 text-sky-900",
  CONTINUE: "bg-emerald-100 text-emerald-800",
  PAIEMENT_A_RENOUVELER: "bg-amber-100 text-amber-900",
  PROBLEME: "bg-red-100 text-red-800",
  A_RECONTACTER: "bg-orange-100 text-orange-900",
  SOUHAITE_ARRETER: "bg-gray-100 text-gray-600",
};

/** Élèves qui demandent encore une action de l’équipe. */
const OPEN: ReadonlySet<StudentFollowUpId> = new Set([
  "A_CLASSER",
  "EN_ATTENTE_CLASSE",
  "PAIEMENT_A_RENOUVELER",
  "PROBLEME",
  "A_RECONTACTER",
]);

export function studentFollowUpsInclude(
  value: string
): value is StudentFollowUpId {
  return (STUDENT_FOLLOW_UP_IDS as readonly string[]).includes(value);
}

export function studentFollowUpLabel(id: string): string {
  if (!studentFollowUpsInclude(id)) return id;
  return LABELS[id];
}

export function studentFollowUpBadgeClass(id: string): string {
  if (!studentFollowUpsInclude(id)) return "bg-gray-100 text-gray-600";
  return BADGE_CLASS[id];
}

export function studentFollowUpIsOpen(id: string): boolean {
  return studentFollowUpsInclude(id) && OPEN.has(id);
}

/** Conserve l’ordre du pipeline et ignore les valeurs inconnues ou absentes. */
export function orderedStudentFollowUps(values: unknown): StudentFollowUpId[] {
  const list = Array.isArray(values)
    ? values
    : typeof values === "string"
      ? [values]
      : [];
  const have = new Set(
    list.filter(
      (value): value is StudentFollowUpId =>
        typeof value === "string" && studentFollowUpsInclude(value)
    )
  );
  return STUDENT_FOLLOW_UP_IDS.filter((id) => have.has(id));
}

/** Au moins un tag qui demande encore une action, ou aucun tag. */
export function studentNeedsFollowUp(values: unknown): boolean {
  const tags = orderedStudentFollowUps(values);
  if (tags.length === 0) return true;
  return tags.some((id) => OPEN.has(id));
}

export const STUDENT_FOLLOW_UP_OPTIONS = STUDENT_FOLLOW_UP_IDS.map((id) => ({
  id,
  label: LABELS[id],
}));
