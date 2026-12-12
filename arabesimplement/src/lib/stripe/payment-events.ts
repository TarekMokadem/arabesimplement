import type { OrderStatus } from "@prisma/client";
import type Stripe from "stripe";
import { prisma } from "@/lib/prisma";
import { ensureEnrollmentsForPaidOrder } from "@/lib/orders/fulfill-order";
import { extendWeeklyAccessAfterRenewal } from "@/lib/orders/sync-course-weekly-subscriptions";
import { isStripeConfigured } from "@/lib/stripe/config";
import { getServerStripe } from "@/lib/stripe/server";
import { stripePaymentMethodTypeFromPaymentIntent } from "@/lib/stripe/stripe-payment-method-type";

/**
 * Événements Stripe dont l'issue est traduite en statut de commande.
 * Tout autre événement de paiement est journalisé comme non contrôlé.
 */
export const CONTROLLED_PAYMENT_EVENTS = [
  "payment_intent.succeeded",
  "payment_intent.payment_failed",
  "payment_intent.canceled",
  "payment_intent.processing",
  "payment_intent.requires_action",
  "payment_intent.created",
  "invoice.paid",
  "invoice.payment_succeeded",
  "invoice.payment_failed",
  "invoice.payment_action_required",
  "invoice.payment_attempt_required",
  "charge.refunded",
] as const;

type ControlledPaymentEvent = (typeof CONTROLLED_PAYMENT_EVENTS)[number];

type PaymentDecision =
  | { action: "paid"; paymentIntentId: string | null; subscriptionId: string | null }
  | { action: "failed"; paymentIntentId: string | null; subscriptionId: string | null }
  | { action: "canceled"; paymentIntentId: string | null; subscriptionId: string | null }
  | { action: "incomplete"; paymentIntentId: string | null; subscriptionId: string | null }
  | { action: "refunded"; paymentIntentId: string | null }
  | { action: "renewal_paid"; subscriptionId: string; periodEnd: number | null }
  | { action: "ignore"; reason: string };

function isControlledEvent(type: string): type is ControlledPaymentEvent {
  return (CONTROLLED_PAYMENT_EVENTS as readonly string[]).includes(type);
}

function subscriptionIdFromInvoice(invoice: Stripe.Invoice): string | null {
  const parent = invoice.parent;
  if (
    parent?.type === "subscription_details" &&
    parent.subscription_details?.subscription
  ) {
    const sub = parent.subscription_details.subscription;
    return typeof sub === "string" ? sub : sub.id;
  }
  const legacy = (invoice as Stripe.Invoice & { subscription?: string | null }).subscription;
  return typeof legacy === "string" ? legacy : null;
}

function paymentIntentIdFrom(value: unknown): string | null {
  if (typeof value === "string" && value.length > 0) return value;
  if (value && typeof value === "object" && "id" in value) {
    const id = (value as { id?: unknown }).id;
    return typeof id === "string" ? id : null;
  }
  return null;
}

function paymentIntentIdFromInvoice(invoice: Stripe.Invoice): string | null {
  const loose = invoice as Stripe.Invoice & {
    payment_intent?: string | Stripe.PaymentIntent | null;
  };
  return paymentIntentIdFrom(loose.payment_intent);
}

/**
 * Traduit un événement Stripe en décision. `null` = ce n'est pas un événement
 * de cycle de paiement (ex. abonnement mis à jour), le routeur le traite ailleurs.
 */
export function classifyStripePaymentEvent(event: Stripe.Event): PaymentDecision | null {
  if (!isControlledEvent(event.type)) return null;

  switch (event.type) {
    case "payment_intent.succeeded": {
      const pi = event.data.object as Stripe.PaymentIntent;
      if (pi.status !== "succeeded") {
        return { action: "ignore", reason: `succeeded reçu avec statut ${pi.status}` };
      }
      return {
        action: "paid",
        paymentIntentId: pi.id,
        subscriptionId: null,
      };
    }
    case "payment_intent.payment_failed": {
      const pi = event.data.object as Stripe.PaymentIntent;
      return {
        action: "failed",
        paymentIntentId: pi.id,
        subscriptionId: null,
      };
    }
    case "payment_intent.canceled": {
      const pi = event.data.object as Stripe.PaymentIntent;
      return {
        action: "canceled",
        paymentIntentId: pi.id,
        subscriptionId: null,
      };
    }
    case "payment_intent.processing":
    case "payment_intent.requires_action":
    case "payment_intent.created": {
      const pi = event.data.object as Stripe.PaymentIntent;
      return {
        action: "incomplete",
        paymentIntentId: pi.id,
        subscriptionId: null,
      };
    }
    case "invoice.paid":
    case "invoice.payment_succeeded": {
      const invoice = event.data.object as Stripe.Invoice;
      const subscriptionId = subscriptionIdFromInvoice(invoice);
      if (invoice.billing_reason === "subscription_cycle" && subscriptionId) {
        return {
          action: "renewal_paid",
          subscriptionId,
          periodEnd: invoice.period_end ?? null,
        };
      }
      return {
        action: "paid",
        paymentIntentId: paymentIntentIdFromInvoice(invoice),
        subscriptionId,
      };
    }
    case "invoice.payment_failed": {
      const invoice = event.data.object as Stripe.Invoice;
      return {
        action: "failed",
        paymentIntentId: paymentIntentIdFromInvoice(invoice),
        subscriptionId: subscriptionIdFromInvoice(invoice),
      };
    }
    case "invoice.payment_action_required":
    case "invoice.payment_attempt_required": {
      const invoice = event.data.object as Stripe.Invoice;
      return {
        action: "incomplete",
        paymentIntentId: paymentIntentIdFromInvoice(invoice),
        subscriptionId: subscriptionIdFromInvoice(invoice),
      };
    }
    case "charge.refunded": {
      const charge = event.data.object as Stripe.Charge;
      const fullyRefunded =
        charge.refunded === true ||
        (charge.amount > 0 && charge.amount_refunded >= charge.amount);
      if (!fullyRefunded) {
        return { action: "ignore", reason: "remboursement partiel, statut inchangé" };
      }
      return {
        action: "refunded",
        paymentIntentId: paymentIntentIdFrom(charge.payment_intent),
      };
    }
    default:
      return null;
  }
}

function targetStatus(action: PaymentDecision["action"]): OrderStatus | null {
  switch (action) {
    case "paid":
      return "PAID";
    case "failed":
      return "FAILED";
    case "canceled":
      return "CANCELED";
    case "refunded":
      return "REFUNDED";
    default:
      return null;
  }
}

/** Un paiement déjà encaissé ou remboursé ne redescend pas. */
function canMove(current: OrderStatus, next: OrderStatus): boolean {
  if (current === next) return false;
  if (current === "REFUNDED") return false;
  if (next === "PAID") {
    return current === "PENDING" || current === "FAILED" || current === "CANCELED";
  }
  if (next === "FAILED") return current === "PENDING";
  if (next === "CANCELED") return current === "PENDING" || current === "FAILED";
  if (next === "REFUNDED") return current === "PAID";
  return false;
}

type LinkedOrder = {
  id: string;
  statut: OrderStatus;
};

async function findOrders(input: {
  paymentIntentId: string | null;
  subscriptionId: string | null;
  metadataOrderId: string | null;
}): Promise<LinkedOrder[]> {
  const select = { id: true, statut: true } as const;
  if (input.paymentIntentId) {
    const byPayment = await prisma.order.findMany({
      where: { stripePaymentIntentId: input.paymentIntentId },
      select,
    });
    if (byPayment.length > 0) return byPayment;
  }
  if (input.metadataOrderId) {
    const byOrder = await prisma.order.findMany({
      where: { id: input.metadataOrderId },
      select,
    });
    if (byOrder.length > 0) return byOrder;
  }
  if (input.subscriptionId) {
    return prisma.order.findMany({
      where: { stripeSubscriptionId: input.subscriptionId },
      select,
    });
  }
  return [];
}

function metadataOrderId(event: Stripe.Event): string | null {
  const object = event.data.object as { metadata?: Record<string, string> | null };
  const id = object.metadata?.orderId?.trim();
  return id ? id : null;
}

/**
 * Applique la décision à la commande liée. Ne crée pas de remboursement
 * et ne supprime pas la commande : chaque issue reste visible dans l'admin.
 * Retourne true si l'événement appartient au cycle de paiement.
 */
export async function applyStripePaymentEvent(event: Stripe.Event): Promise<boolean> {
  const decision = classifyStripePaymentEvent(event);
  if (!decision) {
    if (
      event.type.startsWith("payment_intent.") ||
      event.type.startsWith("invoice.payment") ||
      event.type === "charge.refunded" ||
      event.type === "charge.refund.updated"
    ) {
      console.warn("[webhook stripe] événement de paiement non contrôlé", event.type, event.id);
    }
    return false;
  }

  if (decision.action === "ignore") {
    console.info("[webhook stripe]", event.type, decision.reason, event.id);
    return true;
  }

  if (decision.action === "renewal_paid") {
    if (decision.periodEnd != null) {
      await extendWeeklyAccessAfterRenewal(decision.subscriptionId, decision.periodEnd);
    }
    console.info("[webhook stripe]", event.type, "renouvellement", decision.subscriptionId);
    return true;
  }

  const paymentIntentId =
    "paymentIntentId" in decision ? decision.paymentIntentId : null;
  const subscriptionId =
    "subscriptionId" in decision ? decision.subscriptionId : null;

  const orders = await findOrders({
    paymentIntentId,
    subscriptionId,
    metadataOrderId: metadataOrderId(event),
  });

  if (orders.length === 0) {
    console.info("[webhook stripe]", event.type, decision.action, "aucune commande liée", event.id);
    return true;
  }

  if (decision.action === "incomplete") {
    console.info(
      "[webhook stripe]",
      event.type,
      "non terminé",
      orders.map((o) => o.id).join(",")
    );
    return true;
  }

  const next = targetStatus(decision.action);
  if (!next) return true;

  for (const order of orders) {
    if (!canMove(order.statut, next)) {
      console.info("[webhook stripe]", event.type, "inchangé", order.id, order.statut);
      continue;
    }
    await prisma.order.update({
      where: { id: order.id },
      data: {
        statut: next,
        ...(paymentIntentId ? { stripePaymentIntentId: paymentIntentId } : {}),
        ...(subscriptionId ? { stripeSubscriptionId: subscriptionId } : {}),
      },
    });
    if (next === "PAID") {
      await ensureEnrollmentsForPaidOrder(order.id);
    }
    console.info("[webhook stripe]", event.type, order.statut, "→", next, order.id);
  }

  if (decision.action === "paid" && paymentIntentId) {
    await persistStripePaymentMethodType(
      paymentIntentId,
      orders.map((order) => order.id)
    );
  }

  return true;
}

/** Même règle que le webhook, pour le retour client qui interroge Stripe avant l'événement. */
export async function recordOrderPaymentOutcome(
  orderId: string,
  next: "PAID" | "FAILED" | "CANCELED" | "REFUNDED"
): Promise<boolean> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, statut: true },
  });
  if (!order || !canMove(order.statut, next)) return false;
  await prisma.order.update({
    where: { id: order.id },
    data: { statut: next },
  });
  if (next === "PAID") {
    await ensureEnrollmentsForPaidOrder(order.id);
  }
  return true;
}

async function persistStripePaymentMethodType(
  paymentIntentId: string,
  orderIds: string[]
): Promise<void> {
  if (!isStripeConfigured() || orderIds.length === 0) return;
  try {
    const pmType = await stripePaymentMethodTypeFromPaymentIntent(
      getServerStripe(),
      paymentIntentId
    );
    if (!pmType) return;
    await prisma.order.updateMany({
      where: { id: { in: orderIds } },
      data: { stripePaymentMethodType: pmType },
    });
  } catch (error) {
    console.error("[webhook stripe] moyen de paiement", error);
  }
}
