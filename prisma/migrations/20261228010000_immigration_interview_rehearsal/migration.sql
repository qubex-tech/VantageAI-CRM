-- Immigration Interview Rehearsal (isolated law-firm module)

ALTER TABLE "practice_settings"
ADD COLUMN IF NOT EXISTS "immigrationRehearsalEnabled" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "retell_integrations"
ADD COLUMN IF NOT EXISTS "immigrationRehearsalAgentId" TEXT,
ADD COLUMN IF NOT EXISTS "immigrationRehearsalPublicKey" TEXT;

CREATE TABLE IF NOT EXISTS "imm_matters" (
    "id" TEXT NOT NULL,
    "practiceId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "caseType" TEXT NOT NULL DEFAULT 'marriage_adjustment',
    "status" TEXT NOT NULL DEFAULT 'draft',
    "interviewDate" TIMESTAMP(3),
    "interviewOffice" TEXT,
    "interviewLanguage" TEXT NOT NULL DEFAULT 'en',
    "officerStyle" TEXT NOT NULL DEFAULT 'standard',
    "assignedSequence" JSONB,
    "notes" TEXT,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "imm_matters_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "imm_parties" (
    "id" TEXT NOT NULL,
    "practiceId" TEXT NOT NULL,
    "matterId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "preferredLanguage" TEXT NOT NULL DEFAULT 'en',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "imm_parties_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "imm_client_accounts" (
    "id" TEXT NOT NULL,
    "practiceId" TEXT NOT NULL,
    "partyId" TEXT NOT NULL,
    "otpCode" TEXT,
    "otpExpiresAt" TIMESTAMP(3),
    "otpAttempts" INTEGER NOT NULL DEFAULT 0,
    "inviteToken" TEXT,
    "inviteTokenExpiresAt" TIMESTAMP(3),
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "imm_client_accounts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "imm_fact_sheets" (
    "id" TEXT NOT NULL,
    "practiceId" TEXT NOT NULL,
    "matterId" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "confirmedAt" TIMESTAMP(3),
    "confirmedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "imm_fact_sheets_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "imm_rehearsal_sessions" (
    "id" TEXT NOT NULL,
    "practiceId" TEXT NOT NULL,
    "matterId" TEXT NOT NULL,
    "partyId" TEXT NOT NULL,
    "playbookId" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'scheduled',
    "attemptNumber" INTEGER NOT NULL DEFAULT 1,
    "officerStyle" TEXT NOT NULL DEFAULT 'standard',
    "consentAt" TIMESTAMP(3),
    "consentIp" TEXT,
    "startedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "voiceProvider" TEXT NOT NULL DEFAULT 'mock',
    "retellCallId" TEXT,
    "recordingUrl" TEXT,
    "transcript" TEXT,
    "transcriptJson" JSONB,
    "clientFeedback" JSONB,
    "attorneyReview" JSONB,
    "engineState" JSONB,
    "disposition" TEXT,
    "reviewedByUserId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "imm_rehearsal_sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "imm_session_flags" (
    "id" TEXT NOT NULL,
    "practiceId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'high',
    "message" TEXT NOT NULL,
    "turnIndex" INTEGER,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "imm_session_flags_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "imm_client_accounts_partyId_key" ON "imm_client_accounts"("partyId");
CREATE UNIQUE INDEX IF NOT EXISTS "imm_client_accounts_inviteToken_key" ON "imm_client_accounts"("inviteToken");
CREATE UNIQUE INDEX IF NOT EXISTS "imm_fact_sheets_matterId_key" ON "imm_fact_sheets"("matterId");
CREATE UNIQUE INDEX IF NOT EXISTS "imm_rehearsal_sessions_practiceId_retellCallId_key" ON "imm_rehearsal_sessions"("practiceId", "retellCallId");

CREATE INDEX IF NOT EXISTS "imm_matters_practiceId_idx" ON "imm_matters"("practiceId");
CREATE INDEX IF NOT EXISTS "imm_matters_practiceId_status_idx" ON "imm_matters"("practiceId", "status");
CREATE INDEX IF NOT EXISTS "imm_matters_practiceId_caseType_idx" ON "imm_matters"("practiceId", "caseType");
CREATE INDEX IF NOT EXISTS "imm_parties_practiceId_idx" ON "imm_parties"("practiceId");
CREATE INDEX IF NOT EXISTS "imm_parties_matterId_idx" ON "imm_parties"("matterId");
CREATE INDEX IF NOT EXISTS "imm_parties_practiceId_email_idx" ON "imm_parties"("practiceId", "email");
CREATE INDEX IF NOT EXISTS "imm_client_accounts_practiceId_idx" ON "imm_client_accounts"("practiceId");
CREATE INDEX IF NOT EXISTS "imm_client_accounts_inviteToken_idx" ON "imm_client_accounts"("inviteToken");
CREATE INDEX IF NOT EXISTS "imm_fact_sheets_practiceId_idx" ON "imm_fact_sheets"("practiceId");
CREATE INDEX IF NOT EXISTS "imm_rehearsal_sessions_practiceId_idx" ON "imm_rehearsal_sessions"("practiceId");
CREATE INDEX IF NOT EXISTS "imm_rehearsal_sessions_matterId_idx" ON "imm_rehearsal_sessions"("matterId");
CREATE INDEX IF NOT EXISTS "imm_rehearsal_sessions_partyId_idx" ON "imm_rehearsal_sessions"("partyId");
CREATE INDEX IF NOT EXISTS "imm_rehearsal_sessions_practiceId_status_idx" ON "imm_rehearsal_sessions"("practiceId", "status");
CREATE INDEX IF NOT EXISTS "imm_session_flags_practiceId_idx" ON "imm_session_flags"("practiceId");
CREATE INDEX IF NOT EXISTS "imm_session_flags_sessionId_idx" ON "imm_session_flags"("sessionId");
CREATE INDEX IF NOT EXISTS "imm_session_flags_sessionId_resolved_idx" ON "imm_session_flags"("sessionId", "resolved");

DO $$ BEGIN
  ALTER TABLE "imm_matters" ADD CONSTRAINT "imm_matters_practiceId_fkey"
    FOREIGN KEY ("practiceId") REFERENCES "practices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "imm_matters" ADD CONSTRAINT "imm_matters_createdByUserId_fkey"
    FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "imm_parties" ADD CONSTRAINT "imm_parties_practiceId_fkey"
    FOREIGN KEY ("practiceId") REFERENCES "practices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "imm_parties" ADD CONSTRAINT "imm_parties_matterId_fkey"
    FOREIGN KEY ("matterId") REFERENCES "imm_matters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "imm_client_accounts" ADD CONSTRAINT "imm_client_accounts_practiceId_fkey"
    FOREIGN KEY ("practiceId") REFERENCES "practices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "imm_client_accounts" ADD CONSTRAINT "imm_client_accounts_partyId_fkey"
    FOREIGN KEY ("partyId") REFERENCES "imm_parties"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "imm_fact_sheets" ADD CONSTRAINT "imm_fact_sheets_practiceId_fkey"
    FOREIGN KEY ("practiceId") REFERENCES "practices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "imm_fact_sheets" ADD CONSTRAINT "imm_fact_sheets_matterId_fkey"
    FOREIGN KEY ("matterId") REFERENCES "imm_matters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "imm_fact_sheets" ADD CONSTRAINT "imm_fact_sheets_confirmedByUserId_fkey"
    FOREIGN KEY ("confirmedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "imm_rehearsal_sessions" ADD CONSTRAINT "imm_rehearsal_sessions_practiceId_fkey"
    FOREIGN KEY ("practiceId") REFERENCES "practices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "imm_rehearsal_sessions" ADD CONSTRAINT "imm_rehearsal_sessions_matterId_fkey"
    FOREIGN KEY ("matterId") REFERENCES "imm_matters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "imm_rehearsal_sessions" ADD CONSTRAINT "imm_rehearsal_sessions_partyId_fkey"
    FOREIGN KEY ("partyId") REFERENCES "imm_parties"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "imm_rehearsal_sessions" ADD CONSTRAINT "imm_rehearsal_sessions_reviewedByUserId_fkey"
    FOREIGN KEY ("reviewedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "imm_session_flags" ADD CONSTRAINT "imm_session_flags_practiceId_fkey"
    FOREIGN KEY ("practiceId") REFERENCES "practices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "imm_session_flags" ADD CONSTRAINT "imm_session_flags_sessionId_fkey"
    FOREIGN KEY ("sessionId") REFERENCES "imm_rehearsal_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
