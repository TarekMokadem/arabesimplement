-- CreateEnum
CREATE TYPE "DiscoveryLeadStatus" AS ENUM (
  'NOUVEAU',
  'A_RAPPELER',
  'CRENEAU_NON_CHOISI',
  'PAS_DE_REPONSE',
  'SOUHAITE_S_INSCRIRE',
  'INSCRIT',
  'SANS_SUITE'
);

-- AlterTable
ALTER TABLE "discovery_leads" ADD COLUMN "statut" "DiscoveryLeadStatus" NOT NULL DEFAULT 'NOUVEAU';

UPDATE "discovery_leads"
SET "statut" = 'SANS_SUITE'
WHERE "traite" = true;

-- DropIndex
DROP INDEX "discovery_leads_traite_idx";

-- AlterTable
ALTER TABLE "discovery_leads" DROP COLUMN "traite";

-- CreateIndex
CREATE INDEX "discovery_leads_statut_idx" ON "discovery_leads"("statut");
