-- Rapproche les anciens libellés du nouveau catalogue.
UPDATE "users"
SET "suivi" = array_replace(
  "suivi",
  'EN_ATTENTE_CLASSE'::"StudentFollowUp",
  'PAYE_EN_ATTENTE_CLASSE'::"StudentFollowUp"
)
WHERE 'EN_ATTENTE_CLASSE'::"StudentFollowUp" = ANY("suivi");

UPDATE "users"
SET "suivi" = array_replace(
  "suivi",
  'CONTINUE'::"StudentFollowUp",
  'FORMATION_TERMINEE_CONTINUE'::"StudentFollowUp"
)
WHERE 'CONTINUE'::"StudentFollowUp" = ANY("suivi");

-- « À classer » ne reste que lorsqu’il est le seul tag.
UPDATE "users"
SET "suivi" = array_remove("suivi", 'A_CLASSER'::"StudentFollowUp")
WHERE cardinality("suivi") > 1
  AND 'A_CLASSER'::"StudentFollowUp" = ANY("suivi");
