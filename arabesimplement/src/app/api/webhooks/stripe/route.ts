import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { prisma } from "@/lib/prisma";
import { syncWeeklyRowsFromStripeSubscription } from "@/lib/orders/sync-course-weekly-subscriptions";
import { getServerStripe } from "@/lib/stripe/server";
import { applyStripePaymentEvent } from "@/lib/stripe/payment-events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Stripe abandonne après ~20 s ; on laisse de la marge pour la BDD. */
export const maxDuration = 30;

async function handleStripeEvent(event: Stripe.Event): Promise<void> {
  if (await applyStripePaymentEvent(event)) return;

  if (event.type === "customer.subscription.updated") {
    const sub = event.data.object as Stripe.Subscription;
    if (!sub.id.startsWith("mock_sub_")) {
      await syncWeeklyRowsFromStripeSubscription(sub);
    }
    return;
  }

  if (event.type === "customer.subscription.deleted") {
    const sub = event.data.object as Stripe.Subscription;
    await prisma.courseWeeklySubscription.updateMany({
      where: { stripeSubscriptionId: sub.id },
      data: { status: "CANCELED" },
    });
    await prisma.order.updateMany({
      where: {
        stripeSubscriptionId: sub.id,
        statut: { in: ["PENDING", "FAILED"] },
      },
      data: { statut: "CANCELED" },
    });
  }
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get("stripe-signature");
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();

  if (!secret) {
    console.error(
      "[webhook stripe] STRIPE_WEBHOOK_SECRET manquant — les paiements resteront en attente."
    );
    return NextResponse.json({ error: "Configuration webhook manquante" }, {
      status: 500,
    });
  }

  if (!signature) {
    return NextResponse.json({ error: "Signature manquante" }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    const stripe = getServerStripe();
    event = stripe.webhooks.constructEvent(rawBody, signature, secret);
  } catch (err) {
    console.error("[webhook stripe] Signature", err);
    return NextResponse.json({ error: "Signature invalide" }, { status: 400 });
  }

  try {
    await handleStripeEvent(event);
  } catch (err) {
    console.error("[webhook stripe] Traitement", event.type, err);
    return NextResponse.json({ error: "Traitement échoué" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
