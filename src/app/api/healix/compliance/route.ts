import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/middleware'
import { getLlmComplianceStatus } from '@/lib/ai/phi-compliance'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  await requireAuth(req)
  const status = getLlmComplianceStatus()
  return NextResponse.json({
    apiKeyConfigured: status.apiKeyConfigured,
    baaConfirmed: status.baaConfirmed,
    retentionMode: status.retentionMode,
    requireBaa: status.requireBaa,
    allowed: status.allowed,
    reason: status.reason,
  })
}
