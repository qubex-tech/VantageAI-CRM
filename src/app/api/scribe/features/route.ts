import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/middleware'
import { isAriaScribeEnabled } from '@/lib/aria/enabled'

export const dynamic = 'force-dynamic'

/**
 * GET /api/scribe/features
 * Web bootstrap for Aria. Same practice flag as mobile, plus the signed-in user id
 * so the web home can show this clinician's drafts.
 */
export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req)
    const ariaScribeEnabled = await isAriaScribeEnabled(user.practiceId)

    return NextResponse.json({
      ariaScribeEnabled,
      userId: user.id,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal server error'
    if (message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
