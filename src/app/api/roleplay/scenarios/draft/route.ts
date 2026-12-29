import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/middleware'
import { immigrationDisabledResponse, isImmigrationRehearsalEnabled } from '@/lib/immigration/enabled'
import { draftScenario } from '@/lib/roleplay/draft'

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req)
    if (!user.practiceId) return NextResponse.json({ error: 'Practice ID is required' }, { status: 400 })
    if (!(await isImmigrationRehearsalEnabled(user.practiceId))) {
      return NextResponse.json(immigrationDisabledResponse(), { status: 403 })
    }
    const body = await req.json().catch(() => ({}))
    const prompt = typeof body.prompt === 'string' ? body.prompt : ''
    const documentText = typeof body.documentText === 'string' ? body.documentText : null
    if (!prompt.trim()) return NextResponse.json({ error: 'Describe the conversation first' }, { status: 400 })
    const drafted = await draftScenario(prompt, documentText)
    return NextResponse.json(drafted)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to draft scenario'
    return NextResponse.json({ error: message }, { status: message === 'Unauthorized' ? 401 : 500 })
  }
}
