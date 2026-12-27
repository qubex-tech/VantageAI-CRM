-- Enable Aria for Lonestar Rheumatology. Other practices are unchanged.
-- The insert covers a missing settings row; the update covers an existing one.
UPDATE "practice_settings"
SET
  "ariaScribeEnabled" = true,
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "practiceId" = '8a48db6f-5e3c-461a-bdb9-7eca3d6acb75';

INSERT INTO "practice_settings" (
  "id",
  "practiceId",
  "ariaScribeEnabled",
  "createdAt",
  "updatedAt"
)
SELECT
  'lonestar-aria-settings',
  "practices"."id",
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "practices"
WHERE "practices"."id" = '8a48db6f-5e3c-461a-bdb9-7eca3d6acb75'
  AND NOT EXISTS (
    SELECT 1
    FROM "practice_settings"
    WHERE "practice_settings"."practiceId" = "practices"."id"
  );
