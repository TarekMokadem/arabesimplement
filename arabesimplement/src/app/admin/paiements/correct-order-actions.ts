"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/auth/require-admin";
import { isDatabaseConfigured } from "@/lib/utils/database";
import {
  adminOrderCorrectionSchema,
  type AdminOrderCorrectionInput,
} from "@/lib/validations/admin-order-correction.schema";
import { correctAdminOrder } from "@/lib/orders/correct-admin-order";

export type CorrectOrderResult =
  | { success: true }
  | { success: false; error: string };

function revalidateOrder(orderId: string): void {
  revalidatePath("/admin/paiements");
  revalidatePath(`/admin/paiements/${orderId}`);
  revalidatePath("/admin");
  revalidatePath("/tableau-de-bord");
  revalidatePath("/historique-achats");
}

export async function correctOrderAsAdmin(
  orderId: string,
  raw: AdminOrderCorrectionInput
): Promise<CorrectOrderResult> {
  const admin = await requireAdminSession();
  if (!admin) return { success: false, error: "Non autorisé." };
  if (!isDatabaseConfigured()) {
    return { success: false, error: "Base de données non configurée." };
  }
  if (!orderId.trim()) {
    return { success: false, error: "Commande manquante." };
  }

  const parsed = adminOrderCorrectionSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Données invalides.",
    };
  }

  const result = await correctAdminOrder(orderId.trim(), parsed.data);
  if (!result.success) return result;
  revalidateOrder(orderId.trim());
  return { success: true };
}
