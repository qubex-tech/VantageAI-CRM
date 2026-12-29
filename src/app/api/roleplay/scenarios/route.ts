import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/middleware'
import { immigrationDisabledResponse, isImmigrationRehearsalEnabled } from '@/lib/immigration/enabled'
import { createScenarioFromExample, listPracticeScenarios } from '@/lib/roleplay/staff'

async function staff(req: NextRequest) {
  const user = await requireAuth(req)
  if (!user.practiceId) return { error: NextResponse.json({ error: 'Practice ID is required' }, { status: 400 }) }
  if (!(await isImmigrationRehearsalEnabled(user.practiceId))) {
    return { error: NextResponse.json(immigrationDisabledResponse(), { status: 403 }) }
  }
  return { practiceId: user.practiceId }
}

export async function GET(req: NextRequest) {
  try {
    const auth = await staff(req)
    if ('error' in auth) return auth.error
    const scenarios = await listPracticeScenarios(auth.practiceId)
    return NextResponse.json({ scenarios })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to list scenarios'
    return NextResponse.json({ error: message }, { status: message === 'Unauthorized' ? 401 : 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await staff(req)
    if ('error' in auth) return auth.error
    const body = await req.json().catch(() => ({}))
    const created = await createScenarioFromExample(auth.practiceId, typeof body.exampleId === 'string' ? body.exampleId : 'marriage-interview')
    return NextResponse.json({ id: created.id }, { status: 201 })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create scenario'
    return NextResponse.json({ error: message }, { status: message === 'Unauthorized' ? 401 : 500 })
  }
}
