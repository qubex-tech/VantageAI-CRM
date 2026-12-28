-- Enable Immigration Interview Rehearsal for AFD.
-- Practice id matches the AFD Open Dental practice used by existing CRM scripts.
-- Other practices are unchanged. Insert covers a missing settings row.

UPDATE "practice_settings"
SET
  "immigrationRehearsalEnabled" = true,
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "practiceId" = '6a10eff8-e984-40ab-984b-57880defe60a';

INSERT INTO "practice_settings" (
  "id",
  "practiceId",
  "immigrationRehearsalEnabled",
  "createdAt",
  "updatedAt"
)
SELECT
  'afd-immigration-rehearsal-settings',
  "practices"."id",
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "practices"
WHERE "practices"."id" = '6a10eff8-e984-40ab-984b-57880defe60a'
  AND NOT EXISTS (
    SELECT 1
    FROM "practice_settings"
    WHERE "practice_settings"."practiceId" = "practices"."id"
  );
