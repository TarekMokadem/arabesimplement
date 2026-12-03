import {
  STUDENT_FOLLOW_UP_IDS,
  STUDENT_FOLLOW_UP_OPTIONS,
  studentNeedsFollowUp,
  type StudentFollowUpId,
} from "@/lib/students/follow-up";

export const STUDENT_STATUS_FILTER_IDS = [
  "ALL",
  "OPEN",
  ...STUDENT_FOLLOW_UP_IDS,
] as const;

export type StudentStatusFilterId = (typeof STUDENT_STATUS_FILTER_IDS)[number];

export const STUDENT_STATUS_FILTER_OPTIONS: {
  id: StudentStatusFilterId;
  label: string;
}[] = [
  { id: "ALL", label: "Tous" },
  { id: "OPEN", label: "À suivre" },
  ...STUDENT_FOLLOW_UP_OPTIONS,
];

type StatusFilterWithoutAll = Exclude<StudentStatusFilterId, "ALL">;

const OPPOSITES: Record<
  StatusFilterWithoutAll,
  readonly StatusFilterWithoutAll[]
> = {
  OPEN: ["CONTINUE", "SOUHAITE_ARRETER"],
  A_CLASSER: [],
  EN_ATTENTE_CLASSE: [],
  CONTINUE: ["OPEN"],
  PAIEMENT_A_RENOUVELER: [],
  PROBLEME: [],
  A_RECONTACTER: [],
  SOUHAITE_ARRETER: ["OPEN"],
};

export const STUDENT_ROLE_FILTER_IDS = ["STUDENT", "ADMIN"] as const;
export type StudentRoleFilterId = (typeof STUDENT_ROLE_FILTER_IDS)[number];

export const STUDENT_SORT_IDS = [
  "DATE_DESC",
  "DATE_ASC",
  "NAME_ASC",
  "NAME_DESC",
  "STATUS_ASC",
] as const;

export type StudentSortId = (typeof STUDENT_SORT_IDS)[number];

export const STUDENT_SORT_OPTIONS: { id: StudentSortId; label: string }[] = [
  { id: "DATE_DESC", label: "Plus récent" },
  { id: "DATE_ASC", label: "Plus ancien" },
  { id: "NAME_ASC", label: "Nom A → Z" },
  { id: "NAME_DESC", label: "Nom Z → A" },
  { id: "STATUS_ASC", label: "Tags" },
];

export type StudentInboxRow = {
  fullName: string;
  email: string;
  telephone: string | null;
  role: StudentRoleFilterId;
  suivi: readonly StudentFollowUpId[];
  formationIds: readonly string[];
  formationTitles: readonly string[];
  createdAtMs: number;
};

function statusFiltersInclude(value: string): value is StudentStatusFilterId {
  return (STUDENT_STATUS_FILTER_IDS as readonly string[]).includes(value);
}

/** « Tous » vide la sélection. Les statuts se combinent en OU. */
export function toggleStudentStatusFilter(
  selected: readonly StudentStatusFilterId[],
  clicked: StudentStatusFilterId
): StudentStatusFilterId[] {
  if (clicked === "ALL") return [];
  const next = new Set<StatusFilterWithoutAll>(
    selected.filter((id): id is StatusFilterWithoutAll => id !== "ALL")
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

export function studentStatusFilterIsActive(
  selected: readonly StudentStatusFilterId[],
  id: StudentStatusFilterId
): boolean {
  if (id === "ALL") return selected.length === 0;
  return selected.includes(id);
}

export function studentMatchesStatusFilters(
  suivis: readonly string[],
  selected: readonly StudentStatusFilterId[]
): boolean {
  const filters = selected.filter(
    (id) => id !== "ALL" && statusFiltersInclude(id)
  );
  if (filters.length === 0) return true;
  return filters.some((id) =>
    id === "OPEN" ? studentNeedsFollowUp(suivis) : suivis.includes(id)
  );
}

export function studentMatchesRoleFilters(
  role: string,
  selected: readonly StudentRoleFilterId[]
): boolean {
  if (selected.length === 0) return true;
  return selected.some((id) => id === role);
}

/** Aucune formation cochée = pas de contrainte. Sinon, au moins une en commun. */
export function studentMatchesFormationFilters(
  formationIds: readonly string[],
  selected: readonly string[]
): boolean {
  if (selected.length === 0) return true;
  const have = new Set(formationIds);
  return selected.some((id) => have.has(id));
}

export function studentMatchesSearch(
  student: StudentInboxRow,
  query: string
): boolean {
  const parts = query.trim().toLocaleLowerCase("fr").split(/\s+/).filter(Boolean);
  if (parts.length === 0) return true;
  const haystack = [
    student.fullName,
    student.email,
    student.telephone ?? "",
    ...student.formationTitles,
  ]
    .join(" ")
    .toLocaleLowerCase("fr");
  return parts.every((part) => haystack.includes(part));
}

function compareFr(a: string, b: string): number {
  return a.localeCompare(b, "fr", { sensitivity: "base" });
}

const STATUS_ORDER = new Map(
  STUDENT_FOLLOW_UP_IDS.map((id, index) => [id, index])
);

function pipelineRank(tags: readonly StudentFollowUpId[]): number {
  let best: number = STUDENT_FOLLOW_UP_IDS.length;
  for (const tag of tags) {
    const rank = STATUS_ORDER.get(tag);
    if (rank != null && rank < best) best = rank;
  }
  return best;
}

export function compareStudents(
  a: StudentInboxRow,
  b: StudentInboxRow,
  sort: StudentSortId
): number {
  switch (sort) {
    case "DATE_ASC":
      return a.createdAtMs - b.createdAtMs;
    case "NAME_ASC":
      return compareFr(a.fullName, b.fullName);
    case "NAME_DESC":
      return compareFr(b.fullName, a.fullName);
    case "STATUS_ASC": {
      const order = pipelineRank(a.suivi) - pipelineRank(b.suivi);
      return order !== 0 ? order : compareFr(a.fullName, b.fullName);
    }
    default:
      return b.createdAtMs - a.createdAtMs;
  }
}
