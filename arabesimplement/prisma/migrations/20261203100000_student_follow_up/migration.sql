-- CreateEnum
CREATE TYPE "StudentFollowUp" AS ENUM (
  'A_CLASSER',
  'EN_ATTENTE_CLASSE',
  'CONTINUE',
  'PAIEMENT_A_RENOUVELER',
  'PROBLEME',
  'A_RECONTACTER',
  'SOUHAITE_ARRETER'
);

-- AlterTable
ALTER TABLE "users" ADD COLUMN "suivi" "StudentFollowUp" NOT NULL DEFAULT 'A_CLASSER';

-- CreateIndex
CREATE INDEX "users_suivi_idx" ON "users"("suivi");
