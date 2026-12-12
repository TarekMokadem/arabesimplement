import { z } from "zod";

export const ADMIN_ORDER_STATUTS = [
  "PENDING",
  "PAID",
  "FAILED",
  "CANCELED",
  "REFUNDED",
] as const;

export const ADMIN_ORDER_CHANNEL_IDS = [
  "card",
  "paypal",
  "link",
  "paypal_me",
  "virement",
  "especes",
  "admin_manual",
] as const;

export const adminOrderCorrectionSchema = z.object({
  statut: z.enum(ADMIN_ORDER_STATUTS),
  montantEuros: z.coerce
    .number()
    .positive("Le montant doit être supérieur à 0"),
  channel: z.string().min(1, "Choisissez un canal de paiement"),
  prenom: z.string().min(2, "Le prénom doit contenir au moins 2 caractères"),
  nom: z.string().min(2, "Le nom doit contenir au moins 2 caractères"),
  email: z.string().email("Adresse email invalide"),
  telephone: z.string().min(8, "Indiquez un numéro de téléphone"),
  pays: z.string().min(2, "Veuillez indiquer un pays"),
  sexe: z.enum(["FEMME", "HOMME", ""]),
});

export type AdminOrderCorrectionInput = z.infer<
  typeof adminOrderCorrectionSchema
>;
