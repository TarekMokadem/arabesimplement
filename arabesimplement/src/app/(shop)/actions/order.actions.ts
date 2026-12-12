"use server";

import { headers } from "next/headers";
import type Stripe from "stripe";
import type { OrderFormInput } from "@/lib/validations/order.schema";
import type { CartItem } from "@/store/cart.store";
import { isDatabaseConfigured } from "@/lib/utils/database";
import { isStripeConfigured } from "@/lib/stripe/config";
import { getServerStripe } from "@/lib/stripe/server";
import {
  stripePaymentMethodTypeFromExpandedPaymentIntent,
  stripePaymentMethodTypeFromPaymentIntent,
} from "@/lib/stripe/stripe-payment-method-type";
import { resolveIncompleteSubscriptionInvoicePayment } from "@/lib/stripe/incomplete-subscription-payment";
import {
  paymentIntentCheckoutMethods,
  subscriptionCheckoutPaymentSettings,
} from "@/lib/stripe/checkout-payment-methods";
import { ensureStripeCustomerForCheckout } from "@/lib/stripe/checkout-customer";
import {
  recurringCartStripePriceIdForMinutes,
  recurringCartStripePriceIdsConfigured,
} from "@/lib/stripe/recurring-cart-prices";
import {
  classifyCheckoutCart,
  MIXED_CART_CHECKOUT_ERROR,
} from "@/lib/orders/cart-hourly";
import {
  attachPaymentIntentToOrder,
  createPendingOrderWithItems,
  deletePendingOrder,
  type CheckoutActor,
} from "@/lib/orders/create-pending-order";
import { ensureEnrollmentsForPaidOrder } from "@/lib/orders/fulfill-order";
import { recordOrderPaymentOutcome } from "@/lib/stripe/payment-events";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/app/(auth)/actions";
import { createStripeOnceAmountOffCoupon } from "@/lib/stripe/promo-coupon";
import { cartLinePayableEuros } from "@/lib/orders/cart-pricing";

export type CreateOrderResult =
  | {
      success: true;
      orderId: string;
      clientSecret: string | null;
      stripePublishableKey: string | null;
      paymentMode: "stripe" | "mock";
      checkoutKind: "hourly_only" | "standard";
      totalEuros: number;
      subtotalEuros: number;
      discountEuros: number;
      promoCode: string | null;
    }
  | { success: false; error: string };

async function getClientIp(): Promise<string | null> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  return (
    forwarded?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? null
  );
}

export async function createOrder(
  data: OrderFormInput,
  items: CartItem[],
  promoCode?: string | null
): Promise<CreateOrderResult> {
  if (items.length === 0) {
    return { success: false, error: "Le panier est vide" };
  }

  if (!isDatabaseConfigured()) {
    const classified = classifyCheckoutCart(items);
    if (classified === "mixed") {
      return { success: false, error: MIXED_CART_CHECKOUT_ERROR };
    }
    const checkoutKind =
      classified === "hourly_only" ? "hourly_only" : "standard";
    const totalEuros = items.reduce(
      (s, i) => s + cartLinePayableEuros(i),
      0
    );
    return {
      success: true,
      orderId: `ORD-MOCK-${Date.now()}`,
      clientSecret: null,
      stripePublishableKey: null,
      paymentMode: "mock",
      checkoutKind,
      totalEuros,
      subtotalEuros: totalEuros,
      discountEuros: 0,
      promoCode: null,
    };
  }

  const session = await getSession();
  const actor: CheckoutActor =
    session && (session.role === "STUDENT" || session.role === "ADMIN")
      ? { kind: "authenticated", userId: session.id }
      : { kind: "guest" };

  const clientIp = await getClientIp();
  const pending = await createPendingOrderWithItems(
    data,
    items,
    clientIp,
    actor,
    promoCode
  );
  if (!pending.success) {
    return { success: false, error: pending.error };
  }

  const { orderId, totalEuros, checkoutKind, subtotalEuros, discountEuros, promoCode: appliedPromo } = pending;
  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? null;

  if (!isStripeConfigured()) {
    return {
      success: true,
      orderId,
      clientSecret: null,
      stripePublishableKey: publishableKey,
      paymentMode: "mock",
      checkoutKind,
      totalEuros,
      subtotalEuros,
      discountEuros,
      promoCode: appliedPromo,
    };
  }

  if (!publishableKey) {
    await deletePendingOrder(orderId).catch(() => {});
    return {
      success: false,
      error:
        "Configuration incomplète : ajoutez NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY.",
    };
  }

  const stripe = getServerStripe();

  if (checkoutKind === "hourly_only") {
    if (!recurringCartStripePriceIdsConfigured()) {
      await deletePendingOrder(orderId).catch(() => {});
      return {
        success: false,
        error:
          "Configuration Stripe : créez trois prix récurrents mensuels (60 / 40 / 30 min) " +
          "puis renseignez STRIPE_PRICE_MONTHLY_60, STRIPE_PRICE_MONTHLY_40 et STRIPE_PRICE_MONTHLY_30 dans .env " +
          "(ou les anciennes clés STRIPE_PRICE_WEEKLY_*).",
      };
    }

    let createdSubscriptionId: string | null = null;
    try {
      const customerId = await ensureStripeCustomerForCheckout({
        stripe,
        actor,
        billing: {
          email: data.email,
          prenom: data.prenom,
          nom: data.nom,
        },
        orderId,
      });

      await prisma.order.update({
        where: { id: orderId },
        data: { stripeCustomerId: customerId },
      });

      const orderWithItems = await prisma.order.findUniqueOrThrow({
        where: { id: orderId },
        include: { orderItems: true },
      });

      const subItems: Stripe.SubscriptionCreateParams.Item[] = [];
      for (const oi of orderWithItems.orderItems) {
        if (oi.hourlyMinutes == null) continue;
        const priceId = recurringCartStripePriceIdForMinutes(oi.hourlyMinutes);
        if (!priceId) {
          throw new Error("Prix Stripe récurrent introuvable pour cette durée");
        }
        subItems.push({
          price: priceId,
          quantity: Math.max(1, oi.hourlyQuantity ?? 1),
          metadata: {
            cartLineId: oi.cartLineId ?? "",
            formationId: oi.formationId,
            orderId,
          },
        });
      }

      const subscription = await stripe.subscriptions.create({
        customer: customerId,
        items: subItems,
        metadata: { orderId },
        payment_behavior: "default_incomplete",
        payment_settings: subscriptionCheckoutPaymentSettings(),
        expand: ["latest_invoice"],
        ...(discountEuros > 0 && appliedPromo
          ? {
              discounts: [
                {
                  coupon: await createStripeOnceAmountOffCoupon(stripe, {
                    discountEuros,
                    orderId,
                    promoCode: appliedPromo,
                  }),
                },
              ],
            }
          : {}),
      });
      createdSubscriptionId = subscription.id;

      const { clientSecret, paymentIntentId } =
        await resolveIncompleteSubscriptionInvoicePayment(stripe, subscription);

      await prisma.order.update({
        where: { id: orderId },
        data: {
          stripeSubscriptionId: subscription.id,
          stripePaymentIntentId: paymentIntentId,
        },
      });

      return {
        success: true,
        orderId,
        clientSecret,
        stripePublishableKey: publishableKey,
        paymentMode: "stripe",
        checkoutKind,
        totalEuros,
        subtotalEuros,
        discountEuros,
        promoCode: appliedPromo,
      };
    } catch (e) {
      console.error("[createOrder] Stripe abonnement", e);
      if (createdSubscriptionId) {
        try {
          await stripe.subscriptions.cancel(createdSubscriptionId);
        } catch (ce) {
          console.error("[createOrder] Annulation abonnement orphelin", ce);
        }
      }
      await deletePendingOrder(orderId).catch(() => {});
      return {
        success: false,
        error:
          "Paiement indisponible pour le moment. Réessayez plus tard ou contactez le support.",
      };
    }
  }

  try {
    const amountCents = Math.max(50, Math.round(totalEuros * 100));
    const paymentIntent = await stripe.paymentIntents.create({
      amount: amountCents,
      currency: "eur",
      metadata: {
        orderId,
        ...(appliedPromo ? { promoCode: appliedPromo } : {}),
      },
      ...paymentIntentCheckoutMethods(),
    });

    if (!paymentIntent.client_secret) {
      throw new Error("Stripe : client_secret manquant");
    }

    await attachPaymentIntentToOrder(orderId, paymentIntent.id);

    return {
      success: true,
      orderId,
      clientSecret: paymentIntent.client_secret,
      stripePublishableKey: publishableKey,
      paymentMode: "stripe",
      checkoutKind,
      totalEuros,
      subtotalEuros,
      discountEuros,
      promoCode: appliedPromo,
    };
  } catch (e) {
    console.error("[createOrder] Stripe", e);
    await deletePendingOrder(orderId).catch(() => {});
    return {
      success: false,
      error:
        "Paiement indisponible pour le moment. Réessayez plus tard ou contactez le support.",
    };
  }
}

export type FinalizeMockPaymentResult =
  | { success: true }
  | { success: false; error: string };

/** Sans Stripe : marque la commande comme payée (BDD uniquement). */
export async function finalizeMockPayment(
  orderId: string
): Promise<FinalizeMockPaymentResult> {
  if (orderId.startsWith("ORD-MOCK-")) {
    return { success: true };
  }

  if (isStripeConfigured()) {
    return {
      success: false,
      error: "Utilisez le paiement sécurisé par carte.",
    };
  }

  if (!isDatabaseConfigured()) {
    return { success: true };
  }

  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { orderItems: true },
    });
    if (!order) {
      return { success: false, error: "Commande introuvable." };
    }
    const allHourly =
      order.orderItems.length > 0 &&
      order.orderItems.every((i) => i.hourlyMinutes != null);

    await prisma.order.updateMany({
      where: { id: orderId, statut: "PENDING" },
      data: {
        statut: "PAID",
        ...(allHourly ? { stripeSubscriptionId: `mock_sub_${orderId}` } : {}),
      },
    });
    await ensureEnrollmentsForPaidOrder(orderId);
    return { success: true };
  } catch {
    return { success: false, error: "Mise à jour de la commande impossible." };
  }
}

export type SyncPaidOrderFromStripeResult =
  | { success: true; statut: "PAID" | "PENDING" | "FINAL" }
  | { success: false; error: string };

/**
 * Après `confirmPayment` côté client, le webhook Stripe peut arriver avec un léger retard :
 * cette action interroge l’API Stripe et aligne la commande sur PAID si le paiement / l’abonnement est déjà effectif.
 */
export async function syncPaidOrderFromStripe(
  orderId: string
): Promise<SyncPaidOrderFromStripeResult> {
  const id = orderId?.trim();
  if (!id) {
    return { success: false, error: "Commande invalide." };
  }
  if (!isDatabaseConfigured() || !isStripeConfigured()) {
    return { success: false, error: "Stripe non configuré." };
  }

  const order = await prisma.order.findUnique({
    where: { id },
    select: {
      statut: true,
      stripeSubscriptionId: true,
      stripePaymentIntentId: true,
    },
  });

  if (!order) {
    return { success: false, error: "Commande introuvable." };
  }
  if (order.statut === "PAID") {
    return { success: true, statut: "PAID" };
  }
  if (order.statut !== "PENDING") {
    return { success: true, statut: "FINAL" };
  }

  const stripe = getServerStripe();

  try {
    if (
      order.stripeSubscriptionId &&
      !order.stripeSubscriptionId.startsWith("mock_sub_")
    ) {
      const sub = await stripe.subscriptions.retrieve(
        order.stripeSubscriptionId,
        {
          expand: ["latest_invoice.payment_intent.payment_method"],
        }
      );

      const subscriptionPaid =
        sub.status === "active" ||
        sub.status === "trialing" ||
        (typeof sub.latest_invoice === "object" &&
          sub.latest_invoice !== null &&
          (sub.latest_invoice as Stripe.Invoice).status === "paid");

      if (subscriptionPaid) {
        let pmType: string | null = null;
        const inv = sub.latest_invoice;
        if (typeof inv === "object" && inv !== null) {
          const pit = (
            inv as Stripe.Invoice & {
              payment_intent?: string | Stripe.PaymentIntent | null;
            }
          ).payment_intent;
          if (typeof pit === "object" && pit !== null) {
            pmType = stripePaymentMethodTypeFromExpandedPaymentIntent(
              pit as Stripe.PaymentIntent
            );
          } else if (typeof pit === "string") {
            pmType = await stripePaymentMethodTypeFromPaymentIntent(
              stripe,
              pit
            );
          }
        }
        await prisma.order.update({
          where: { id },
          data: {
            statut: "PAID",
            ...(pmType != null ? { stripePaymentMethodType: pmType } : {}),
          },
        });
        await ensureEnrollmentsForPaidOrder(id);
        return { success: true, statut: "PAID" };
      }
      if (sub.status === "canceled" || sub.status === "incomplete_expired") {
        await recordOrderPaymentOutcome(id, "CANCELED");
        return { success: true, statut: "FINAL" };
      }
      return { success: true, statut: "PENDING" };
    }

    if (order.stripePaymentIntentId) {
      const pi = await stripe.paymentIntents.retrieve(
        order.stripePaymentIntentId,
        { expand: ["payment_method"] }
      );
      if (pi.status === "succeeded") {
        const pmType = stripePaymentMethodTypeFromExpandedPaymentIntent(pi);
        await prisma.order.update({
          where: { id },
          data: {
            statut: "PAID",
            ...(pmType != null ? { stripePaymentMethodType: pmType } : {}),
          },
        });
        await ensureEnrollmentsForPaidOrder(id);
        return { success: true, statut: "PAID" };
      }
      if (pi.status === "canceled") {
        await recordOrderPaymentOutcome(id, "CANCELED");
        return { success: true, statut: "FINAL" };
      }
      if (pi.status === "requires_payment_method" && pi.last_payment_error) {
        await recordOrderPaymentOutcome(id, "FAILED");
        return { success: true, statut: "FINAL" };
      }
    }

    return { success: true, statut: "PENDING" };
  } catch (e) {
    console.error("[syncPaidOrderFromStripe]", e);
    return { success: false, error: "Synchronisation Stripe impossible." };
  }
}

export type CheckoutPrefill = {
  isLoggedIn: boolean;
  prenom: string;
  nom: string;
  email: string;
  telephone: string;
  sexe: "FEMME" | "HOMME" | "";
};

export async function getCheckoutPrefill(): Promise<CheckoutPrefill> {
  const session = await getSession();
  if (!session) {
    return {
      isLoggedIn: false,
      prenom: "",
      nom: "",
      email: "",
      telephone: "",
      sexe: "",
    };
  }

  if (!isDatabaseConfigured()) {
    return {
      isLoggedIn: true,
      prenom: session.prenom,
      nom: session.nom,
      email: session.email,
      telephone: "",
      sexe: "",
    };
  }

  const user = await prisma.user.findUnique({
    where: { id: session.id },
    select: { prenom: true, nom: true, email: true, telephone: true, sexe: true },
  });

  const sexe =
    user?.sexe === "FEMME" || user?.sexe === "HOMME" ? user.sexe : "";

  return {
    isLoggedIn: true,
    prenom: user?.prenom ?? session.prenom,
    nom: user?.nom ?? session.nom,
    email: user?.email ?? session.email,
    telephone: user?.telephone ?? "",
    sexe,
  };
}
