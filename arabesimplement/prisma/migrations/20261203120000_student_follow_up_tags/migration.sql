-- Le suivi passe d’un seul statut à une liste de tags.
DROP INDEX IF EXISTS "users_suivi_idx";

ALTER TABLE "users" ALTER COLUMN "suivi" DROP DEFAULT;

ALTER TABLE "users"
  ALTER COLUMN "suivi" TYPE "StudentFollowUp"[]
  USING ARRAY["suivi"]::"StudentFollowUp"[];

ALTER TABLE "users"
  ALTER COLUMN "suivi" SET DEFAULT ARRAY['A_CLASSER']::"StudentFollowUp"[];

CREATE INDEX "users_suivi_idx" ON "users" USING GIN ("suivi");
