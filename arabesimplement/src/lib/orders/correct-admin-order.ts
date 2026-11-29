import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isDatabaseConfigured } from "@/lib/utils/database";
import { ensureEnrollmentsForPaidOrder } from "@/lib/orders/fulfill-order";
import type { OrderBillingSnapshot } from "@/lib/orders/billing-snapshot";
import type { AdminOrderCorrectionInput } from "@/lib/validations/admin-order-correction.schema";

export type CorrectAdminOrderResult =
  | { success: true }
  | { success: false; error: string };

/**
 * Rectifie le statut, le montant, le canal et la facturation d’une commande.
 * Un passage en payé inscrit l’élève. Aucun remboursement Stripe n’est lancé.
 */
export async function correctAdminOrder(
  orderId: string,
  data: AdminOrderCorrectionInput
): Promise<CorrectAdminOrderResult> {
  if (!isDatabaseConfigured()) {
    return { success: false, error: "Base de données non configurée." };
  }

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      statut: true,
      total: true,
      stripeSubscriptionId: true,
      orderItems: { select: { hourlyMinutes: true } },
    },
  });
  if (!order) {
    return { success: false, error: "Commande introuvable." };
  }

  const billingSnapshot: OrderBillingSnapshot = {
    prenom: data.prenom.trim(),
    nom: data.nom.trim(),
    email: data.email.trim().toLowerCase(),
    telephone: data.telephone.trim(),
    pays: data.pays.trim(),
    sexe: data.sexe === "" ? null : data.sexe,
  };

  const hasHourlyItems = order.orderItems.some((i) => i.hourlyMinutes != null);
  let stripeSubscriptionId = order.stripeSubscriptionId;
  if (
    data.statut === "PAID" &&
    hasHourlyItems &&
    !stripeSubscriptionId
  ) {
    stripeSubscriptionId = `mock_sub_${order.id}`;
  }

  const total = new Prisma.Decimal(data.montantEuros.toFixed(2));
  const amountChanged = Number(order.total) !== data.montantEuros;
  const becamePaid = data.statut === "PAID" && order.statut !== "PAID";

  try {
    await prisma.order.update({
      where: { id: order.id },
      data: {
        statut: data.statut,
        total,
        ...(amountChanged
          ? { subtotalEuros: total, discountEuros: new Prisma.Decimal(0) }
          : {}),
        billingSnapshot,
        stripePaymentMethodType: data.channel,
        stripeSubscriptionId,
      },
    });
  } catch (e) {
    console.error("[correctAdminOrder] persist", e);
    return { success: false, error: "Enregistrement impossible." };
  }

  if (becamePaid) {
    try {
      await ensureEnrollmentsForPaidOrder(order.id);
    } catch (e) {
      console.error("[correctAdminOrder] fulfill", e);
    }
  }

  return { success: true };
}
