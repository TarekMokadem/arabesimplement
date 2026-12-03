"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/auth/require-admin";
import { isDatabaseConfigured } from "@/lib/utils/database";
import { prismaActionErrorMessage } from "@/lib/utils/prisma-action-error";
import {
  orderedStudentFollowUps,
  studentFollowUpsInclude,
} from "@/lib/students/follow-up";

export type StudentFollowUpResult =
  | { success: true }
  | { success: false; error: string };

export async function setStudentFollowUps(
  userId: string,
  suivis: readonly string[]
): Promise<StudentFollowUpResult> {
  const admin = await requireAdminSession();
  if (!admin) return { success: false, error: "Non autorisé." };
  if (!isDatabaseConfigured()) {
    return { success: false, error: "Base de données non configurée." };
  }
  if (suivis.some((id) => !studentFollowUpsInclude(id))) {
    return { success: false, error: "Tag inconnu." };
  }
  const next = orderedStudentFollowUps(suivis);
  if (next.length === 0) {
    return { success: false, error: "Choisissez au moins un tag." };
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    if (!user) return { success: false, error: "Élève introuvable." };
    if (user.role !== "STUDENT") {
      return { success: false, error: "Seuls les élèves ont des tags." };
    }

    await prisma.user.update({
      where: { id: userId },
      data: { suivi: next },
    });
    revalidatePath("/admin/utilisateurs");
    revalidatePath(`/admin/utilisateurs/${userId}`);
    return { success: true };
  } catch (e) {
    return {
      success: false,
      error: prismaActionErrorMessage(e, "Mise à jour impossible."),
    };
  }
}
