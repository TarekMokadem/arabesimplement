import type { OrderStatus } from "@prisma/client";

export function orderStatusLabel(
  s: OrderStatus,
  options?: { stripeStillOpen?: boolean }
): string {
  switch (s) {
    case "PAID":
      return "Payé";
    case "PENDING":
      return options?.stripeStillOpen ? "Non terminé" : "En attente";
    case "FAILED":
      return "Échoué";
    case "CANCELED":
      return "Annulé";
    case "REFUNDED":
      return "Remboursé";
    default:
      return s;
  }
}

export function orderStatusLabelForChannel(
  s: OrderStatus,
  channel: string
): string {
  return orderStatusLabel(s, {
    stripeStillOpen: s === "PENDING" && channel.startsWith("Stripe"),
  });
}

export function orderCanBeMarkedPaid(s: OrderStatus): boolean {
  return s === "PENDING" || s === "FAILED" || s === "CANCELED";
}

export function orderStatusBadgeClass(s: OrderStatus): string {
  switch (s) {
    case "PAID":
      return "bg-accent/10 text-accent";
    case "PENDING":
      return "bg-amber-100 text-amber-900";
    case "FAILED":
      return "bg-red-100 text-red-800";
    case "CANCELED":
      return "bg-gray-200 text-gray-700";
    default:
      return "bg-gray-100 text-gray-600";
  }
}
