import type {
  FormationStatus,
  OrderStatus,
  StudentSex,
  WeeklySubscriptionStatus,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isDatabaseConfigured } from "@/lib/utils/database";
import { orderedStudentFollowUps, type StudentFollowUpId } from "@/lib/students/follow-up";
import {
  parseBillingSnapshot,
  readBillingSnapshotFields,
} from "@/lib/orders/billing-snapshot";
import { paymentChannelLabel } from "@/lib/stripe/stripe-payment-method-type";
import {
  formatCreneauSummaryForCart,
  parseJourneeSlotsFromJson,
} from "@/lib/creneau-display";

export type AdminStats = {
  revenusThisMois: number;
  revenusPreviousMois: number;
  newStudents: number;
  newStudentsPrevious: number;
  formationsActives: number;
  paidOrdersThisMois: number;
};

export type AdminRecentOrder = {
  id: string;
  userLabel: string;
  formationLabel: string;
  amount: number;
  dateIso: string;
  status: OrderStatus;
  paymentChannelLabel: string;
};

export type AdminCreneauOccupancy = {
  id: string;
  label: string;
  current: number;
  max: number;
};

export type AdminActivityEntry = {
  id: string;
  text: string;
  timeLabel: string;
};

export type AdminFormationRow = {
  id: string;
  titre: string;
  slug: string;
  prix: number;
  prixPromo: number | null;
  statut: FormationStatus;
  inscrits: number;
  imageUrl: string | null;
};

export type AdminUserFormation = {
  id: string;
  titre: string;
};

export type AdminUserRow = {
  id: string;
  prenom: string;
  nom: string;
  email: string;
  telephone: string | null;
  role: "STUDENT" | "ADMIN";
  suivi: StudentFollowUpId[];
  formations: AdminUserFormation[];
  formationsCount: number;
  createdAt: Date;
};

export type AdminPaymentRow = {
  id: string;
  userLabel: string;
  formationLabel: string;
  montant: number;
  statut: OrderStatus;
  date: Date;
  /** Si renseigné, la commande est un abonnement Stripe. */
  stripeSubscriptionId: string | null;
  /** Stripe, PayPal via Stripe, ou PayPal.me. */
  paymentChannelLabel: string;
  /** Résumé des lignes d’abonnement cours à la carte liées à la commande. */
  weeklySubscriptionHint: string | null;
};

export type AdminOrderDetailLine = {
  id: string;
  formationTitre: string;
  schedulingMode: string;
  creneauLabel: string | null;
  hourlyMinutes: number | null;
  hourlyQuantity: number;
  printedBooklet: boolean;
  unitPriceEuros: number;
  lineTotalEuros: number;
};

export type AdminOrderWeeklyLine = {
  status: WeeklySubscriptionStatus;
  hourlyMinutes: number;
  bundleQuantity: number;
  currentPeriodEnd: Date | null;
};

export type AdminOrderDetail = {
  id: string;
  statut: OrderStatus;
  createdAt: Date;
  totalEuros: number;
  subtotalEuros: number;
  discountEuros: number;
  promoCode: string | null;
  paymentChannelLabel: string;
  stripePaymentMethodType: string | null;
  billing: {
    prenom: string;
    nom: string;
    email: string;
    telephone: string;
    pays: string;
    sexe: StudentSex | null;
  } | null;
  linkedUser: {
    id: string;
    prenom: string;
    nom: string;
    email: string;
  } | null;
  reglement: {
    signedAt: Date | null;
    ip: string | null;
    version: string | null;
  };
  lines: AdminOrderDetailLine[];
  weeklySubscriptions: AdminOrderWeeklyLine[];
};

function weeklySubscriptionHintFromRows(
  statuses: WeeklySubscriptionStatus[]
): string | null {
  if (statuses.length === 0) return null;
  const count = (s: WeeklySubscriptionStatus) =>
    statuses.filter((x) => x === s).length;
  const parts: string[] = [];
  const nActive = count("ACTIVE");
  const nPaused = count("PAUSED");
  const nPastDue = count("PAST_DUE");
  const nCanceled = count("CANCELED");
  if (nActive) parts.push(`${nActive} actif(s)`);
  if (nPaused) parts.push(`${nPaused} en pause`);
  if (nPastDue) parts.push(`${nPastDue} impayé`);
  if (nCanceled) parts.push(`${nCanceled} résilié(s)`);
  return `Abonnement hebdo : ${parts.join(", ")}`;
}

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function previousMonthStart(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth() - 1, 1);
}

function orderUserLabel(
  user: { prenom: string; nom: string } | null,
  billingSnapshot: unknown
): string {
  if (user) {
    return `${user.prenom} ${user.nom.charAt(0)}.`;
  }
  const snap = parseBillingSnapshot(billingSnapshot);
  if (snap) {
    return `${snap.prenom} ${snap.nom.charAt(0)}. (facturation)`;
  }
  return "—";
}

function formatRelativeTime(date: Date): string {
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "À l'instant";
  if (mins < 60) return `Il y a ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Il y a ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `Il y a ${days} j`;
  return date.toLocaleDateString("fr-FR");
}

export async function getAdminStats(): Promise<AdminStats> {
  if (!isDatabaseConfigured()) {
    return {
      revenusThisMois: 0,
      revenusPreviousMois: 0,
      newStudents: 0,
      newStudentsPrevious: 0,
      formationsActives: 0,
      paidOrdersThisMois: 0,
    };
  }

  const now = new Date();
  const thisMonth = startOfMonth(now);
  const prevMonth = previousMonthStart(now);

  const [
    revThisAgg,
    revPrevAgg,
    newStudents,
    newStudentsPrevious,
    formationsActives,
    paidOrdersThisMois,
  ] = await Promise.all([
    prisma.order.aggregate({
      where: {
        statut: "PAID",
        createdAt: { gte: thisMonth },
      },
      _sum: { total: true },
    }),
    prisma.order.aggregate({
      where: {
        statut: "PAID",
        createdAt: { gte: prevMonth, lt: thisMonth },
      },
      _sum: { total: true },
    }),
    prisma.user.count({
      where: { role: "STUDENT", createdAt: { gte: thisMonth } },
    }),
    prisma.user.count({
      where: {
        role: "STUDENT",
        createdAt: { gte: prevMonth, lt: thisMonth },
      },
    }),
    prisma.formation.count({ where: { statut: "ACTIVE" } }),
    prisma.order.count({
      where: { statut: "PAID", createdAt: { gte: thisMonth } },
    }),
  ]);

  return {
    revenusThisMois: Number(revThisAgg._sum.total ?? 0),
    revenusPreviousMois: Number(revPrevAgg._sum.total ?? 0),
    newStudents,
    newStudentsPrevious,
    formationsActives,
    paidOrdersThisMois,
  };
}

export async function getAdminRecentOrders(
  limit = 5
): Promise<AdminRecentOrder[]> {
  if (!isDatabaseConfigured()) return [];
  const orders = await prisma.order.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      user: { select: { prenom: true, nom: true } },
      orderItems: {
        include: { formation: { select: { titre: true } } },
      },
    },
  });

  return orders.map((o) => ({
    id: o.id,
    userLabel: orderUserLabel(o.user, o.billingSnapshot),
    formationLabel: o.orderItems.map((i) => i.formation.titre).join(", "),
    amount: Number(o.total),
    dateIso: o.createdAt.toISOString().slice(0, 10),
    status: o.statut,
    paymentChannelLabel: paymentChannelLabel({
      statut: o.statut,
      stripePaymentIntentId: o.stripePaymentIntentId,
      stripeSubscriptionId: o.stripeSubscriptionId,
      stripePaymentMethodType: o.stripePaymentMethodType,
    }),
  }));
}

export async function getAdminCreneauOccupancy(
  limit = 12
): Promise<AdminCreneauOccupancy[]> {
  if (!isDatabaseConfigured()) return [];
  const creneaux = await prisma.creneau.findMany({
    orderBy: { createdAt: "asc" },
    take: limit,
    include: {
      formation: { select: { titre: true } },
      _count: { select: { enrollments: true } },
    },
  });
  return creneaux.map((c) => ({
    id: c.id,
    label: `${c.nom} — ${c.formation.titre}`,
    current: c._count.enrollments,
    max: c.placesMax,
  }));
}

export async function getAdminRecentActivity(
  limit = 6
): Promise<AdminActivityEntry[]> {
  if (!isDatabaseConfigured()) return [];

  const [enrollments, messages, orders, discoveryLeads] = await Promise.all([
    prisma.enrollment.findMany({
      orderBy: { createdAt: "desc" },
      take: 4,
      include: {
        user: { select: { prenom: true, nom: true } },
        formation: { select: { titre: true } },
      },
    }),
    prisma.contactMessage.findMany({
      orderBy: { createdAt: "desc" },
      take: 4,
    }),
    prisma.order.findMany({
      where: { statut: "PAID" },
      orderBy: { createdAt: "desc" },
      take: 4,
      include: { user: { select: { prenom: true, nom: true } } },
    }),
    prisma.discoveryLead
      .findMany({
        orderBy: { createdAt: "desc" },
        take: 4,
        select: { id: true, prenom: true, nom: true, createdAt: true },
      })
      .catch((e) => {
        console.error("[getAdminRecentActivity] discovery leads", e);
        return [];
      }),
  ]);

  type Tagged = { at: Date; entry: AdminActivityEntry };
  const items: Tagged[] = [];

  for (const e of enrollments) {
    items.push({
      at: e.createdAt,
      entry: {
        id: `enr-${e.id}`,
        text: `${e.user.prenom} ${e.user.nom.charAt(0)}. — inscription « ${e.formation.titre} »`,
        timeLabel: formatRelativeTime(e.createdAt),
      },
    });
  }
  for (const m of messages) {
    items.push({
      at: m.createdAt,
      entry: {
        id: `msg-${m.id}`,
        text: `Message de ${m.nom} : ${m.sujet}`,
        timeLabel: formatRelativeTime(m.createdAt),
      },
    });
  }
  for (const o of orders) {
    const label = orderUserLabel(o.user, o.billingSnapshot);
    items.push({
      at: o.createdAt,
      entry: {
        id: `ord-${o.id}`,
        text: `Paiement reçu de ${label} (${Number(o.total)} €)`,
        timeLabel: formatRelativeTime(o.createdAt),
      },
    });
  }
  for (const d of discoveryLeads) {
    items.push({
      at: d.createdAt,
      entry: {
        id: `disc-${d.id}`,
        text: `Cours découverte — ${d.prenom} ${d.nom.charAt(0)}.`,
        timeLabel: formatRelativeTime(d.createdAt),
      },
    });
  }

  items.sort((a, b) => b.at.getTime() - a.at.getTime());
  return items.slice(0, limit).map((t) => t.entry);
}

export async function getAdminFormationsList(): Promise<AdminFormationRow[]> {
  if (!isDatabaseConfigured()) return [];
  const rows = await prisma.formation.findMany({
    orderBy: { createdAt: "asc" },
    include: {
      _count: { select: { enrollments: true } },
    },
  });
  return rows.map((f) => ({
    id: f.id,
    titre: f.titre,
    slug: f.slug,
    prix: Number(f.prix),
    prixPromo: f.prixPromo ? Number(f.prixPromo) : null,
    statut: f.statut,
    inscrits: f._count.enrollments,
    imageUrl: f.imageUrl,
  }));
}

export async function getAdminUserList(): Promise<AdminUserRow[]> {
  if (!isDatabaseConfigured()) return [];
  const users = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      enrollments: {
        select: {
          formationId: true,
          formation: { select: { titre: true } },
        },
      },
    },
  });
  return users.map((u) => {
    const formations = uniqueFormations(u.enrollments);
    return {
      id: u.id,
      prenom: u.prenom,
      nom: u.nom,
      email: u.email,
      telephone: u.telephone,
      role: u.role,
      suivi: orderedStudentFollowUps(u.suivi),
      formations,
      formationsCount: formations.length,
      createdAt: u.createdAt,
    };
  });
}

function uniqueFormations(
  enrollments: { formationId: string; formation: { titre: string } }[]
): AdminUserFormation[] {
  const byId = new Map<string, AdminUserFormation>();
  for (const enrollment of enrollments) {
    if (!byId.has(enrollment.formationId)) {
      byId.set(enrollment.formationId, {
        id: enrollment.formationId,
        titre: enrollment.formation.titre,
      });
    }
  }
  return [...byId.values()].sort((a, b) =>
    a.titre.localeCompare(b.titre, "fr", { sensitivity: "base" })
  );
}

export async function getUserForAdminById(id: string) {
  if (!isDatabaseConfigured()) return null;
  return prisma.user.findUnique({
    where: { id },
    include: {
      _count: { select: { orders: true, enrollments: true } },
    },
  });
}

export async function getAdminOrdersList(): Promise<AdminPaymentRow[]> {
  if (!isDatabaseConfigured()) return [];
  const orders = await prisma.order.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      user: { select: { prenom: true, nom: true } },
      orderItems: {
        include: { formation: { select: { titre: true } } },
      },
      courseWeeklySubscriptions: { select: { status: true } },
    },
  });
  return orders.map((o) => ({
    id: o.id,
    userLabel: orderUserLabel(o.user, o.billingSnapshot),
    formationLabel: o.orderItems.map((i) => i.formation.titre).join(", "),
    montant: Number(o.total),
    statut: o.statut,
    date: o.createdAt,
    stripeSubscriptionId: o.stripeSubscriptionId,
    paymentChannelLabel: paymentChannelLabel({
      statut: o.statut,
      stripePaymentIntentId: o.stripePaymentIntentId,
      stripeSubscriptionId: o.stripeSubscriptionId,
      stripePaymentMethodType: o.stripePaymentMethodType,
    }),
    weeklySubscriptionHint: weeklySubscriptionHintFromRows(
      o.courseWeeklySubscriptions.map((s) => s.status)
    ),
  }));
}

export async function getAdminOrderById(
  id: string
): Promise<AdminOrderDetail | null> {
  if (!isDatabaseConfigured() || !id.trim()) return null;

  const order = await prisma.order.findUnique({
    where: { id: id.trim() },
    include: {
      user: { select: { id: true, prenom: true, nom: true, email: true } },
      orderItems: {
        include: {
          formation: { select: { titre: true, schedulingMode: true } },
          creneau: {
            select: {
              nom: true,
              jours: true,
              heureDebut: true,
              dureeMinutes: true,
              journeeSlots: true,
            },
          },
        },
      },
      courseWeeklySubscriptions: {
        select: {
          status: true,
          hourlyMinutes: true,
          bundleQuantity: true,
          currentPeriodEnd: true,
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!order) return null;

  const billing = readBillingSnapshotFields(order.billingSnapshot);

  return {
    id: order.id,
    statut: order.statut,
    createdAt: order.createdAt,
    totalEuros: Number(order.total),
    subtotalEuros:
      order.subtotalEuros != null
        ? Number(order.subtotalEuros)
        : Number(order.total),
    discountEuros:
      order.discountEuros != null ? Number(order.discountEuros) : 0,
    promoCode: order.promoCodeSnapshot,
    paymentChannelLabel: paymentChannelLabel({
      statut: order.statut,
      stripePaymentIntentId: order.stripePaymentIntentId,
      stripeSubscriptionId: order.stripeSubscriptionId,
      stripePaymentMethodType: order.stripePaymentMethodType,
    }),
    stripePaymentMethodType: order.stripePaymentMethodType,
    billing,
    linkedUser: order.user
      ? {
          id: order.user.id,
          prenom: order.user.prenom,
          nom: order.user.nom,
          email: order.user.email,
        }
      : null,
    reglement: {
      signedAt: order.reglementSigneAt,
      ip: order.reglementIp,
      version: order.reglementVersion,
    },
    lines: order.orderItems.map((oi) => {
      const unit = Number(oi.prixUnitaire);
      const qty = Math.max(1, oi.hourlyQuantity ?? 1);
      return {
        id: oi.id,
        formationTitre: oi.formation.titre,
        schedulingMode: oi.formation.schedulingMode,
        creneauLabel: oi.creneau
          ? formatCreneauSummaryForCart(
              oi.creneau.nom,
              parseJourneeSlotsFromJson(oi.creneau.journeeSlots),
              {
                jours: oi.creneau.jours,
                heureDebut: oi.creneau.heureDebut,
                dureeMinutes: oi.creneau.dureeMinutes,
              }
            )
          : null,
        hourlyMinutes: oi.hourlyMinutes,
        hourlyQuantity: qty,
        printedBooklet: oi.printedBooklet,
        unitPriceEuros: unit,
        lineTotalEuros: unit * qty,
      };
    }),
    weeklySubscriptions: order.courseWeeklySubscriptions.map((s) => ({
      status: s.status,
      hourlyMinutes: s.hourlyMinutes,
      bundleQuantity: s.bundleQuantity,
      currentPeriodEnd: s.currentPeriodEnd,
    })),
  };
}
