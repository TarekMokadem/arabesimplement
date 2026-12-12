export const STUDENT_FOLLOW_UP_GROUPS = [
  {
    id: "paiement",
    label: "Paiements",
    ids: [
      "PAYE_EN_ATTENTE_CLASSE",
      "EN_ATTENTE_PAIEMENT",
      "PAIEMENT_A_RENOUVELER",
      "RETARD_PAIEMENT",
    ],
  },
  {
    id: "cours",
    label: "Cours",
    ids: [
      "COURS_EN_COURS",
      "FORMATION_TERMINEE_CONTINUE",
      "FORMATION_TERMINEE_DECISION",
      "EN_PAUSE",
      "SOUHAITE_ARRETER",
      "A_ARRETE",
      "PROBLEME",
      "A_RECONTACTER",
      "EN_ATTENTE_REPONSE",
      "CLASSE_A_TROUVER",
      "CHANGEMENT_PROFESSEUR",
      "COURS_A_RATTRAPER",
      "TEMOIGNAGE_A_DEMANDER",
    ],
  },
] as const;

export const STUDENT_FOLLOW_UP_IDS = [
  "A_CLASSER",
  ...STUDENT_FOLLOW_UP_GROUPS.flatMap((group) => group.ids),
] as const;

export type StudentFollowUpId = (typeof STUDENT_FOLLOW_UP_IDS)[number];

const LEGACY_TO_CURRENT: Record<string, StudentFollowUpId> = {
  EN_ATTENTE_CLASSE: "PAYE_EN_ATTENTE_CLASSE",
  CONTINUE: "FORMATION_TERMINEE_CONTINUE",
};

const LABELS: Record<StudentFollowUpId, string> = {
  A_CLASSER: "À classer",
  PAYE_EN_ATTENTE_CLASSE: "Payé – En attente de classe",
  EN_ATTENTE_PAIEMENT: "En attente de paiement",
  PAIEMENT_A_RENOUVELER: "Paiement à renouveler",
  RETARD_PAIEMENT: "Retard de paiement",
  COURS_EN_COURS: "Cours en cours",
  FORMATION_TERMINEE_CONTINUE: "Formation terminée – Souhaite continuer",
  FORMATION_TERMINEE_DECISION: "Formation terminée – En attente de décision",
  EN_PAUSE: "En pause",
  SOUHAITE_ARRETER: "Souhaite arrêter",
  A_ARRETE: "A arrêté",
  PROBLEME: "Problème à régler",
  A_RECONTACTER: "À recontacter",
  EN_ATTENTE_REPONSE: "En attente de réponse",
  CLASSE_A_TROUVER: "Classe à trouver",
  CHANGEMENT_PROFESSEUR: "Changement de professeur",
  COURS_A_RATTRAPER: "Cours à rattraper",
  TEMOIGNAGE_A_DEMANDER: "Témoignage à demander",
};

const BADGE_CLASS: Record<StudentFollowUpId, string> = {
  A_CLASSER: "bg-secondary text-secondary-foreground",
  PAYE_EN_ATTENTE_CLASSE: "bg-sky-100 text-sky-900",
  EN_ATTENTE_PAIEMENT: "bg-amber-100 text-amber-900",
  PAIEMENT_A_RENOUVELER: "bg-amber-100 text-amber-900",
  RETARD_PAIEMENT: "bg-red-100 text-red-800",
  COURS_EN_COURS: "bg-emerald-100 text-emerald-800",
  FORMATION_TERMINEE_CONTINUE: "bg-emerald-100 text-emerald-800",
  FORMATION_TERMINEE_DECISION: "bg-sky-100 text-sky-900",
  EN_PAUSE: "bg-gray-100 text-gray-700",
  SOUHAITE_ARRETER: "bg-gray-200 text-gray-700",
  A_ARRETE: "bg-gray-100 text-gray-600",
  PROBLEME: "bg-red-100 text-red-800",
  A_RECONTACTER: "bg-orange-100 text-orange-900",
  EN_ATTENTE_REPONSE: "bg-orange-100 text-orange-900",
  CLASSE_A_TROUVER: "bg-sky-100 text-sky-900",
  CHANGEMENT_PROFESSEUR: "bg-violet-100 text-violet-900",
  COURS_A_RATTRAPER: "bg-amber-100 text-amber-900",
  TEMOIGNAGE_A_DEMANDER: "bg-violet-100 text-violet-900",
};

/** Tags qui ne demandent plus d’action tant qu’ils sont seuls. */
const SETTLED: ReadonlySet<StudentFollowUpId> = new Set([
  "COURS_EN_COURS",
  "A_ARRETE",
]);

export function canonicalStudentFollowUp(value: string): StudentFollowUpId | null {
  if ((STUDENT_FOLLOW_UP_IDS as readonly string[]).includes(value)) {
    return value as StudentFollowUpId;
  }
  return LEGACY_TO_CURRENT[value] ?? null;
}

export function studentFollowUpsInclude(
  value: string
): value is StudentFollowUpId {
  return canonicalStudentFollowUp(value) !== null;
}

export function studentFollowUpLabel(id: string): string {
  const canonical = canonicalStudentFollowUp(id);
  if (!canonical) return id;
  return LABELS[canonical];
}

export function studentFollowUpBadgeClass(id: string): string {
  const canonical = canonicalStudentFollowUp(id);
  if (!canonical) return "bg-gray-100 text-gray-600";
  return BADGE_CLASS[canonical];
}

export function studentFollowUpIsOpen(id: string): boolean {
  const canonical = canonicalStudentFollowUp(id);
  return canonical !== null && !SETTLED.has(canonical);
}

/**
 * Conserve l’ordre du catalogue. « À classer » disparaît dès qu’un autre tag
 * est présent, et revient lorsqu’il ne reste plus rien.
 */
export function orderedStudentFollowUps(values: unknown): StudentFollowUpId[] {
  const list = Array.isArray(values)
    ? values
    : typeof values === "string"
      ? [values]
      : [];
  const have = new Set<StudentFollowUpId>();
  for (const value of list) {
    if (typeof value !== "string") continue;
    const canonical = canonicalStudentFollowUp(value);
    if (canonical) have.add(canonical);
  }
  const specific = STUDENT_FOLLOW_UP_IDS.filter(
    (id) => id !== "A_CLASSER" && have.has(id)
  );
  if (specific.length > 0) return specific;
  return ["A_CLASSER"];
}

/** Au moins un tag qui demande encore une action. */
export function studentNeedsFollowUp(values: unknown): boolean {
  return orderedStudentFollowUps(values).some((id) => !SETTLED.has(id));
}
