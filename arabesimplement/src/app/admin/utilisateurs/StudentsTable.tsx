"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Mail, Pencil, Search, UserCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/utils";
import {
  studentFollowUpBadgeClass,
  studentFollowUpLabel,
  type StudentFollowUpId,
} from "@/lib/students/follow-up";
import {
  STUDENT_ROLE_FILTER_IDS,
  STUDENT_SORT_OPTIONS,
  STUDENT_STATUS_FILTER_GROUPS,
  compareStudents,
  studentMatchesFormationFilters,
  studentMatchesRoleFilters,
  studentMatchesSearch,
  studentMatchesStatusFilters,
  studentStatusFilterIsActive,
  toggleStudentStatusFilter,
  type StudentRoleFilterId,
  type StudentSortId,
  type StudentStatusFilterId,
} from "@/lib/students/student-inbox";
import { DeleteUserButton } from "@/app/admin/utilisateurs/DeleteUserButton";
import { FormationFilterMenu } from "@/app/admin/utilisateurs/FormationFilterMenu";

export type StudentListFormation = {
  id: string;
  titre: string;
};

export type StudentListRow = {
  id: string;
  prenom: string;
  nom: string;
  fullName: string;
  email: string;
  telephone: string | null;
  role: StudentRoleFilterId;
  suivi: StudentFollowUpId[];
  formations: StudentListFormation[];
  createdAtMs: number;
  dateLabel: string;
};

const sortSelectClass =
  "h-8 rounded-lg border border-input bg-white px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const ROLE_LABEL: Record<StudentRoleFilterId, string> = {
  STUDENT: "Élèves",
  ADMIN: "Admins",
};

export function StudentsTable({
  students,
  formations,
  adminId,
}: {
  students: StudentListRow[];
  formations: StudentListFormation[];
  adminId: string | null;
}) {
  const [statusFilters, setStatusFilters] = useState<StudentStatusFilterId[]>([
    "OPEN",
  ]);
  const [roles, setRoles] = useState<StudentRoleFilterId[]>(["STUDENT"]);
  const [formationIds, setFormationIds] = useState<string[]>([]);
  const [sort, setSort] = useState<StudentSortId>("DATE_DESC");
  const [query, setQuery] = useState("");

  const population = useMemo(() => {
    return students.filter(
      (student) =>
        studentMatchesRoleFilters(student.role, roles) &&
        studentMatchesFormationFilters(
          student.formations.map((formation) => formation.id),
          formationIds
        ) &&
        studentMatchesSearch(
          {
            fullName: student.fullName,
            email: student.email,
            telephone: student.telephone,
            role: student.role,
            suivi: student.suivi,
            formationIds: student.formations.map((formation) => formation.id),
            formationTitles: student.formations.map((formation) => formation.titre),
            createdAtMs: student.createdAtMs,
          },
          query
        )
    );
  }, [students, roles, formationIds, query]);

  const visible = useMemo(() => {
    return population
      .filter((student) =>
        studentMatchesStatusFilters(student.suivi, statusFilters)
      )
      .sort((a, b) =>
        compareStudents(
          {
            fullName: a.fullName,
            email: a.email,
            telephone: a.telephone,
            role: a.role,
            suivi: a.suivi,
            formationIds: a.formations.map((formation) => formation.id),
            formationTitles: a.formations.map((formation) => formation.titre),
            createdAtMs: a.createdAtMs,
          },
          {
            fullName: b.fullName,
            email: b.email,
            telephone: b.telephone,
            role: b.role,
            suivi: b.suivi,
            formationIds: b.formations.map((formation) => formation.id),
            formationTitles: b.formations.map((formation) => formation.titre),
            createdAtMs: b.createdAtMs,
          },
          sort
        )
      );
  }, [population, statusFilters, sort]);

  const countFor = (id: StudentStatusFilterId): number => {
    if (id === "ALL") return population.length;
    return population.filter((student) =>
      studentMatchesStatusFilters(student.suivi, [id])
    ).length;
  };

  const toggleRole = (role: StudentRoleFilterId) => {
    setRoles((prev) =>
      prev.includes(role) ? prev.filter((value) => value !== role) : [...prev, role]
    );
  };

  return (
    <div className="space-y-4">
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Nom, e-mail, téléphone, formation…"
          aria-label="Rechercher un élève"
          className="pl-10"
        />
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {STUDENT_ROLE_FILTER_IDS.map((role) => (
            <Button
              key={role}
              type="button"
              size="sm"
              variant={roles.includes(role) ? "secondary" : "outline"}
              aria-pressed={roles.includes(role)}
              onClick={() => toggleRole(role)}
            >
              {ROLE_LABEL[role]}
            </Button>
          ))}
          <FormationFilterMenu
            options={formations}
            selected={formationIds}
            onChange={setFormationIds}
          />
        </div>
        <label className="flex items-center gap-2 shrink-0 text-sm text-gray-600">
          <span className="whitespace-nowrap">Trier par</span>
          <select
            className={sortSelectClass}
            value={sort}
            onChange={(e) => setSort(e.target.value as StudentSortId)}
            aria-label="Trier les élèves"
          >
            {STUDENT_SORT_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="space-y-3">
        {STUDENT_STATUS_FILTER_GROUPS.map((group) => (
          <div key={group.id} className="flex flex-wrap items-center gap-1.5">
            {group.label ? (
              <span className="mr-1 text-xs font-medium uppercase tracking-wide text-gray-500">
                {group.label}
              </span>
            ) : null}
            {group.options.map((filter) => {
              const active = studentStatusFilterIsActive(statusFilters, filter.id);
              return (
                <Button
                  key={filter.id}
                  type="button"
                  size="sm"
                  variant={active ? "secondary" : "outline"}
                  aria-pressed={active}
                  onClick={() =>
                    setStatusFilters((prev) =>
                      toggleStudentStatusFilter(prev, filter.id)
                    )
                  }
                >
                  {filter.label}
                  <span className="ml-1.5 text-xs opacity-70">
                    {countFor(filter.id)}
                  </span>
                </Button>
              );
            })}
          </div>
        ))}
      </div>

      <p className="text-sm text-gray-500">
        {visible.length} affiché{visible.length > 1 ? "s" : ""}
        {population.length !== students.length
          ? ` · ${population.length} pour cette recherche`
          : ""}
      </p>

      <Card className="bg-white">
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full min-w-[980px]">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left p-4 font-medium text-gray-600">Nom</th>
                <th className="text-left p-4 font-medium text-gray-600">Email</th>
                <th className="text-left p-4 font-medium text-gray-600">Tags</th>
                <th className="text-left p-4 font-medium text-gray-600">
                  Formations
                </th>
                <th className="text-left p-4 font-medium text-gray-600">
                  Inscrit le
                </th>
                <th className="text-left p-4 font-medium text-gray-600">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="p-8 text-center text-gray-500 text-sm"
                  >
                    {students.length === 0
                      ? "Aucun utilisateur en base."
                      : "Aucun élève pour ces filtres."}
                  </td>
                </tr>
              ) : (
                visible.map((student) => (
                  <tr key={student.id} className="border-b hover:bg-gray-50">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary/10">
                          <span className="font-bold text-secondary">
                            {(student.prenom.trim()[0] ?? "?").toUpperCase()}
                            {(student.nom.trim()[0] ?? "?").toUpperCase()}
                          </span>
                        </div>
                        <Link
                          href={`/admin/utilisateurs/${student.id}`}
                          className="font-medium text-primary hover:text-secondary hover:underline"
                        >
                          {student.fullName}
                        </Link>
                      </div>
                    </td>
                    <td
                      className="p-4 max-w-[200px] truncate text-gray-600"
                      title={student.email}
                    >
                      {student.email}
                    </td>
                    <td className="p-4">
                      {student.role === "STUDENT" ? (
                        <div className="flex max-w-xs flex-wrap gap-1">
                          {student.suivi.map((tag) => (
                            <Badge
                              key={tag}
                              className={studentFollowUpBadgeClass(tag)}
                            >
                              {studentFollowUpLabel(tag)}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <Badge className="bg-secondary/20 text-amber-900">
                          Admin
                        </Badge>
                      )}
                    </td>
                    <td className="p-4 text-sm text-gray-600">
                      <FormationNames formations={student.formations} />
                    </td>
                    <td className="p-4 whitespace-nowrap text-gray-500">
                      {student.dateLabel}
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-1">
                        <Link
                          href={`/admin/utilisateurs/${student.id}`}
                          className={cn(
                            buttonVariants({ variant: "ghost", size: "icon-sm" })
                          )}
                          aria-label={`Fiche ${student.prenom}`}
                        >
                          <UserCircle className="h-4 w-4" />
                        </Link>
                        <Link
                          href={`/admin/utilisateurs/${student.id}/modifier`}
                          className={cn(
                            buttonVariants({ variant: "ghost", size: "icon-sm" })
                          )}
                          aria-label={`Modifier ${student.prenom}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </Link>
                        <a
                          href={`mailto:${student.email}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-primary hover:bg-muted"
                          aria-label={`Écrire à ${student.email}`}
                        >
                          <Mail className="h-4 w-4" />
                        </a>
                        {adminId ? (
                          <DeleteUserButton
                            userId={student.id}
                            userLabel={student.fullName}
                            disabled={student.id === adminId}
                          />
                        ) : null}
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

function FormationNames({
  formations,
}: {
  formations: StudentListFormation[];
}) {
  if (formations.length === 0) {
    return <span className="text-gray-400">Aucune</span>;
  }
  const shown = formations.slice(0, 2).map((formation) => formation.titre);
  const extra = formations.length - shown.length;
  return (
    <span title={formations.map((formation) => formation.titre).join(", ")}>
      {shown.join(", ")}
      {extra > 0 ? ` +${extra}` : ""}
    </span>
  );
}
