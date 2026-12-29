import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/middleware'
import { learnerSettleView } from '@/lib/roleplay/session'
import { staffOwnsTestSession } from '@/lib/roleplay/staff-session'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: NextRequest, ctx: Ctx) {
  const user = await requireAuth(req)
  if (!user.practiceId) return NextResponse.json({ error: 'Practice ID is required' }, { status: 400 })
  const { id } = await ctx.params
  if (!(await staffOwnsTestSession(id, user.practiceId, user.id))) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
  const view = await learnerSettleView(id, user.practiceId, user.name || 'there')
  if (!view) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(view)
}
