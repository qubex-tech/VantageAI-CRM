-- AlterTable
ALTER TABLE "healix_conversations" ADD COLUMN "title" TEXT;

-- CreateTable
CREATE TABLE "healix_approvals" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "practiceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "toolName" TEXT NOT NULL,
    "toolArgs" JSONB NOT NULL,
    "label" TEXT,
    "why" TEXT,
    "risk" TEXT NOT NULL DEFAULT 'medium',
    "status" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "healix_approvals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "healix_approvals_conversationId_status_idx" ON "healix_approvals"("conversationId", "status");

-- CreateIndex
CREATE INDEX "healix_approvals_practiceId_idx" ON "healix_approvals"("practiceId");

-- CreateIndex
CREATE INDEX "healix_approvals_userId_idx" ON "healix_approvals"("userId");

-- AddForeignKey
ALTER TABLE "healix_approvals" ADD CONSTRAINT "healix_approvals_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "healix_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "healix_approvals" ADD CONSTRAINT "healix_approvals_practiceId_fkey" FOREIGN KEY ("practiceId") REFERENCES "practices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "healix_approvals" ADD CONSTRAINT "healix_approvals_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
