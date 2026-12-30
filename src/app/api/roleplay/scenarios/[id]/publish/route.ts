import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/middleware'
import { immigrationDisabledResponse, isImmigrationRehearsalEnabled } from '@/lib/immigration/enabled'
import { publishScenario } from '@/lib/roleplay/staff'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: NextRequest, ctx: Ctx) {
  try {
    const user = await requireAuth(req)
    if (!user.practiceId) return NextResponse.json({ error: 'Practice ID is required' }, { status: 400 })
    if (!(await isImmigrationRehearsalEnabled(user.practiceId))) {
      return NextResponse.json(immigrationDisabledResponse(), { status: 403 })
    }
    const { id } = await ctx.params
    const published = await publishScenario(user.practiceId, id)
    if ('error' in published) return NextResponse.json({ error: published.error }, { status: published.status })
    return NextResponse.json({ versionId: published.versionId })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to publish scenario'
    return NextResponse.json({ error: message }, { status: message === 'Unauthorized' ? 401 : 500 })
  }
}
