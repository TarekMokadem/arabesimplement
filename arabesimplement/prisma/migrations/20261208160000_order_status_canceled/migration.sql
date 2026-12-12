-- Annulation Stripe distincte d'un échec de paiement.
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'CANCELED';
