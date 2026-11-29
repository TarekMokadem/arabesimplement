"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { Resolver } from "react-hook-form";
import type { OrderStatus, StudentSex } from "@prisma/client";
import { toast } from "sonner";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  adminOrderCorrectionSchema,
  ADMIN_ORDER_CHANNEL_IDS,
  ADMIN_ORDER_STATUTS,
  type AdminOrderCorrectionInput,
} from "@/lib/validations/admin-order-correction.schema";
import { orderStatusLabel } from "@/lib/orders/order-status-display";
import { adminRecordedChannelLabel } from "@/lib/orders/admin-recorded-channel";
import { stripeTunnelChannelLabel } from "@/lib/stripe/stripe-payment-method-type";
import { BILLING_COUNTRIES } from "@/lib/geo/billing-countries";
import { correctOrderAsAdmin } from "@/app/admin/paiements/correct-order-actions";

const selectClass =
  "flex h-8 w-full rounded-lg border border-input bg-white px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

function channelLabel(id: string): string {
  return (
    adminRecordedChannelLabel(id) ??
    stripeTunnelChannelLabel(id === "paypal_me" ? "paypal_me" : id)
  );
}

function knownChannel(value: string | null): string {
  const id = value?.trim() ?? "";
  return id.length > 0 ? id : "admin_manual";
}

function channelOptions(current: string | null): string[] {
  const ids: string[] = [...ADMIN_ORDER_CHANNEL_IDS];
  const extra = knownChannel(current);
  if (!(ADMIN_ORDER_CHANNEL_IDS as readonly string[]).includes(extra)) {
    ids.unshift(extra);
  }
  return ids;
}

function paysOptions(current: string | undefined): string[] {
  const list = [...BILLING_COUNTRIES] as string[];
  const pays = current?.trim() ?? "";
  if (pays.length > 0 && !list.includes(pays)) {
    list.unshift(pays);
  }
  return list;
}

export function AdminOrderCorrectionForm({
  orderId,
  statut,
  montantEuros,
  channel,
  billing,
}: {
  orderId: string;
  statut: OrderStatus;
  montantEuros: number;
  channel: string | null;
  billing: {
    prenom: string;
    nom: string;
    email: string;
    telephone: string;
    pays: string;
    sexe: StudentSex | null;
  } | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useForm<AdminOrderCorrectionInput>({
    resolver: zodResolver(
      adminOrderCorrectionSchema
    ) as Resolver<AdminOrderCorrectionInput>,
    defaultValues: {
      statut,
      montantEuros,
      channel: knownChannel(channel),
      prenom: billing?.prenom ?? "",
      nom: billing?.nom ?? "",
      email: billing?.email ?? "",
      telephone: billing?.telephone ?? "",
      pays: billing?.pays || "France",
      sexe: billing?.sexe ?? "",
    },
  });
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = form;

  const onSubmit = (data: AdminOrderCorrectionInput) => {
    startTransition(async () => {
      const r = await correctOrderAsAdmin(orderId, data);
      if (r.success) {
        toast.success("Paiement mis à jour.");
        router.refresh();
      } else {
        toast.error(r.error);
      }
    });
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      <p className="text-sm text-gray-600">
        Corrigez un statut erroné (ex. « échoué » alors que le règlement a bien
        eu lieu) ou les coordonnées. Un passage en « payé » inscrit l’élève. Aucun
        remboursement Stripe n’est lancé.
      </p>

      <div className="grid sm:grid-cols-3 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="statut">Statut</Label>
          <select id="statut" className={selectClass} {...register("statut")}>
            {ADMIN_ORDER_STATUTS.map((s) => (
              <option key={s} value={s}>
                {orderStatusLabel(s)}
              </option>
            ))}
          </select>
          {errors.statut ? (
            <p className="text-xs text-red-600">{errors.statut.message}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="montantEuros">Montant (€)</Label>
          <Input
            id="montantEuros"
            type="number"
            step="0.01"
            min="0.01"
            {...register("montantEuros")}
          />
          {errors.montantEuros ? (
            <p className="text-xs text-red-600">{errors.montantEuros.message}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="channel">Canal</Label>
          <select id="channel" className={selectClass} {...register("channel")}>
            {channelOptions(channel).map((id) => (
              <option key={id} value={id}>
                {channelLabel(id)}
              </option>
            ))}
          </select>
          {errors.channel ? (
            <p className="text-xs text-red-600">{errors.channel.message}</p>
          ) : null}
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="prenom">Prénom</Label>
          <Input id="prenom" {...register("prenom")} />
          {errors.prenom ? (
            <p className="text-xs text-red-600">{errors.prenom.message}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="nom">Nom</Label>
          <Input id="nom" {...register("nom")} />
          {errors.nom ? (
            <p className="text-xs text-red-600">{errors.nom.message}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="email">E-mail</Label>
          <Input id="email" type="email" {...register("email")} />
          {errors.email ? (
            <p className="text-xs text-red-600">{errors.email.message}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="telephone">Téléphone</Label>
          <Input id="telephone" {...register("telephone")} />
          {errors.telephone ? (
            <p className="text-xs text-red-600">{errors.telephone.message}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pays">Pays</Label>
          <select id="pays" className={selectClass} {...register("pays")}>
            {paysOptions(billing?.pays).map((country) => (
              <option key={country} value={country}>
                {country}
              </option>
            ))}
          </select>
          {errors.pays ? (
            <p className="text-xs text-red-600">{errors.pays.message}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sexe">Sexe</Label>
          <select id="sexe" className={selectClass} {...register("sexe")}>
            <option value="">—</option>
            <option value="FEMME">Femme</option>
            <option value="HOMME">Homme</option>
          </select>
        </div>
      </div>

      <Button type="submit" disabled={pending}>
        <Save className="h-4 w-4 mr-2" />
        {pending ? "Enregistrement…" : "Enregistrer les corrections"}
      </Button>
    </form>
  );
}
