-- Generic AI roleplay engine. Existing immigration tables stay in place.

CREATE TABLE IF NOT EXISTS "roleplay_scenarios" (
    "id" TEXT NOT NULL,
    "practiceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "currentVersionId" TEXT,
    "sourcePrompt" TEXT NOT NULL DEFAULT '',
    "draft" JSONB,
    "testedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "roleplay_scenarios_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "roleplay_scenario_versions" (
    "id" TEXT NOT NULL,
    "practiceId" TEXT NOT NULL,
    "scenarioId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "definition" JSONB NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "roleplay_scenario_versions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "roleplay_assignments" (
    "id" TEXT NOT NULL,
    "practiceId" TEXT NOT NULL,
    "scenarioId" TEXT NOT NULL,
    "learnerType" TEXT NOT NULL,
    "learnerId" TEXT NOT NULL,
    "contextType" TEXT,
    "contextId" TEXT,
    "minutes" INTEGER NOT NULL,
    "language" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "attemptPolicy" JSONB NOT NULL,
    "dueAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "roleplay_assignments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "roleplay_sessions" (
    "id" TEXT NOT NULL,
    "practiceId" TEXT NOT NULL,
    "assignmentId" TEXT NOT NULL,
    "scenarioVersionId" TEXT NOT NULL,
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "focusTopicId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'assigned',
    "language" TEXT NOT NULL DEFAULT 'en',
    "consentAt" TIMESTAMP(3),
    "roomName" TEXT,
    "recordingKey" TEXT,
    "recordingEgressId" TEXT,
    "isTest" BOOLEAN NOT NULL DEFAULT false,
    "startedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "disconnectedAt" TIMESTAMP(3),
    "endReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "roleplay_sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "roleplay_turns" (
    "id" TEXT NOT NULL,
    "practiceId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "index" INTEGER NOT NULL,
    "speaker" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "startMs" INTEGER NOT NULL,
    "endMs" INTEGER NOT NULL,
    "topicId" TEXT,
    "interrupted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "roleplay_turns_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "roleplay_learner_results" (
    "id" TEXT NOT NULL,
    "practiceId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "coaching" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "roleplay_learner_results_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "roleplay_scenarios_practiceId_idx" ON "roleplay_scenarios"("practiceId");
CREATE INDEX IF NOT EXISTS "roleplay_scenarios_practiceId_status_idx" ON "roleplay_scenarios"("practiceId", "status");
CREATE UNIQUE INDEX IF NOT EXISTS "roleplay_scenario_versions_scenarioId_version_key" ON "roleplay_scenario_versions"("scenarioId", "version");
CREATE INDEX IF NOT EXISTS "roleplay_scenario_versions_practiceId_idx" ON "roleplay_scenario_versions"("practiceId");
CREATE INDEX IF NOT EXISTS "roleplay_assignments_practiceId_idx" ON "roleplay_assignments"("practiceId");
CREATE INDEX IF NOT EXISTS "roleplay_assignments_practiceId_learnerType_learnerId_idx" ON "roleplay_assignments"("practiceId", "learnerType", "learnerId");
CREATE INDEX IF NOT EXISTS "roleplay_sessions_practiceId_idx" ON "roleplay_sessions"("practiceId");
CREATE INDEX IF NOT EXISTS "roleplay_sessions_practiceId_status_idx" ON "roleplay_sessions"("practiceId", "status");
CREATE UNIQUE INDEX IF NOT EXISTS "roleplay_turns_sessionId_index_key" ON "roleplay_turns"("sessionId", "index");
CREATE INDEX IF NOT EXISTS "roleplay_turns_practiceId_idx" ON "roleplay_turns"("practiceId");
CREATE UNIQUE INDEX IF NOT EXISTS "roleplay_learner_results_sessionId_key" ON "roleplay_learner_results"("sessionId");
CREATE INDEX IF NOT EXISTS "roleplay_learner_results_practiceId_idx" ON "roleplay_learner_results"("practiceId");

ALTER TABLE "roleplay_scenarios" ADD CONSTRAINT "roleplay_scenarios_practiceId_fkey" FOREIGN KEY ("practiceId") REFERENCES "practices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "roleplay_scenario_versions" ADD CONSTRAINT "roleplay_scenario_versions_practiceId_fkey" FOREIGN KEY ("practiceId") REFERENCES "practices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "roleplay_scenario_versions" ADD CONSTRAINT "roleplay_scenario_versions_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "roleplay_scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "roleplay_assignments" ADD CONSTRAINT "roleplay_assignments_practiceId_fkey" FOREIGN KEY ("practiceId") REFERENCES "practices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "roleplay_assignments" ADD CONSTRAINT "roleplay_assignments_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "roleplay_scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "roleplay_sessions" ADD CONSTRAINT "roleplay_sessions_practiceId_fkey" FOREIGN KEY ("practiceId") REFERENCES "practices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "roleplay_sessions" ADD CONSTRAINT "roleplay_sessions_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "roleplay_assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "roleplay_sessions" ADD CONSTRAINT "roleplay_sessions_scenarioVersionId_fkey" FOREIGN KEY ("scenarioVersionId") REFERENCES "roleplay_scenario_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "roleplay_turns" ADD CONSTRAINT "roleplay_turns_practiceId_fkey" FOREIGN KEY ("practiceId") REFERENCES "practices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "roleplay_turns" ADD CONSTRAINT "roleplay_turns_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "roleplay_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "roleplay_learner_results" ADD CONSTRAINT "roleplay_learner_results_practiceId_fkey" FOREIGN KEY ("practiceId") REFERENCES "practices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "roleplay_learner_results" ADD CONSTRAINT "roleplay_learner_results_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "roleplay_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
