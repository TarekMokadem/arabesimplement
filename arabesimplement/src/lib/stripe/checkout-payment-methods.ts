import type Stripe from "stripe";

/**
 * Bancontact et EPS restent activés sur le compte Stripe, mais personne ne les
 * utilise : ils encombrent le formulaire et masquent la carte.
 */
const UNUSED_AT_CHECKOUT = ["bancontact", "eps"] as const;

export function paymentIntentCheckoutMethods(): Pick<
  Stripe.PaymentIntentCreateParams,
  "automatic_payment_methods" | "excluded_payment_method_types"
> {
  return {
    automatic_payment_methods: { enabled: true },
    excluded_payment_method_types: [...UNUSED_AT_CHECKOUT],
  };
}

/** Abonnement : prélèvement par carte. Les autres moyens passent par PayPal.me. */
export function subscriptionCheckoutPaymentSettings(): Stripe.SubscriptionCreateParams.PaymentSettings {
  return {
    save_default_payment_method: "on_subscription",
    payment_method_types: ["card"],
  };
}
