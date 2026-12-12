import Link from "next/link";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/utils";
import { getAdminFormationsList, getAdminUserList } from "@/lib/data/admin.service";
import { isDatabaseConfigured } from "@/lib/utils/database";
import { requireAdminSession } from "@/lib/auth/require-admin";
import { StudentsTable } from "./StudentsTable";

/** Données toujours à jour (évite un cache statique stale sur la liste). */
export const dynamic = "force-dynamic";

export default async function UtilisateursPage() {
  const db = isDatabaseConfigured();
  const adminSession = await requireAdminSession();
  const utilisateurs = db ? await getAdminUserList() : [];
  const formations = db ? await getAdminFormationsList() : [];

  const students = utilisateurs.map((user) => ({
    id: user.id,
    prenom: user.prenom,
    nom: user.nom,
    fullName: `${user.prenom} ${user.nom}`.trim(),
    email: user.email,
    telephone: user.telephone,
    role: user.role,
    suivi: user.suivi,
    formations: user.formations,
    createdAtMs: user.createdAt.getTime(),
    dateLabel: user.createdAt.toLocaleDateString("fr-FR"),
  }));

  const formationOptions = [...formations]
    .map((formation) => ({ id: formation.id, titre: formation.titre }))
    .sort((a, b) => a.titre.localeCompare(b.titre, "fr", { sensitivity: "base" }));

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-2xl font-bold text-primary sm:text-3xl">
            Élèves
          </h1>
          <p className="mt-1 text-gray-500">
            Les tags se choisissent sur la fiche. Ici, filtrez par paiement, par cours ou par formation.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/utilisateurs/nouveau"
            className={cn(buttonVariants({ variant: "secondary" }))}
          >
            <UserPlus className="h-4 w-4 mr-2" />
            Ajouter un client
          </Link>
          <Button variant="outline" disabled>
            Exporter CSV
          </Button>
        </div>
      </div>
      {!db && (
        <p className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          Configurez DATABASE_URL pour afficher les utilisateurs.
        </p>
      )}
      <StudentsTable
        students={students}
        formations={formationOptions}
        adminId={adminSession?.id ?? null}
      />
    </div>
  );
}
