import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/middleware'
import { isVantageAdmin } from '@/lib/permissions'
import { getRetellClient } from '@/lib/retell-api'
import type { RetellApiClient } from '@/lib/retell-api'

export function normalizeUser(user: Awaited<ReturnType<typeof requireAuth>>) {
  return {
    ...user,
    name: user.name ?? null,
  }
}

export function resolvePracticeId(
  req: NextRequest,
  user: Awaited<ReturnType<typeof requireAuth>>
): string | null {
  const queryPracticeId = req.nextUrl.searchParams.get('practiceId')
  if (queryPracticeId && isVantageAdmin(normalizeUser(user))) {
    return queryPracticeId
  }
  return user.practiceId
}

export function formatZodError(error: unknown): string | null {
  if (!error || typeof error !== 'object' || !('name' in error) || error.name !== 'ZodError') {
    return null
  }
  const zodError = error as unknown as {
    issues: Array<{ path: (string | number)[]; message: string }>
  }
  return zodError.issues
    .map((issue) => {
      const path = issue.path.join('.')
      return `${path}: ${issue.message}`
    })
    .join(', ')
}

export function retellHttpStatus(error: unknown): number {
  if (!(error instanceof Error)) return 500
  if (error.message === 'Unauthorized') return 401
  const msg = error.message.toLowerCase()
  if (
    msg.includes('not configured') ||
    msg.includes('invalid') ||
    msg.includes('required') ||
    msg.includes('cannot update llm') ||
    msg.includes('cannot find') ||
    msg.includes('not found')
  ) {
    return 400
  }
  if (msg.includes('401') || msg.includes('api key is missing') || msg.includes('unauthorized')) {
    return 400
  }
  return 500
}

export async function requireRetellClient(
  req: NextRequest
): Promise<
  | { ok: true; practiceId: string; client: RetellApiClient; user: Awaited<ReturnType<typeof requireAuth>> }
  | { ok: false; response: NextResponse }
> {
  const user = await requireAuth(req)
  const practiceId = resolvePracticeId(req, user)
  if (!practiceId) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Practice ID is required' }, { status: 400 }),
    }
  }

  try {
    const client = await getRetellClient(practiceId)
    return { ok: true, practiceId, client, user }
  } catch (error) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            error instanceof Error
              ? error.message
              : 'RetellAI integration not configured for this practice',
        },
        { status: 400 }
      ),
    }
  }
}

export function parseOptionalInt(value: string | null): number | undefined {
  if (value == null || value.trim() === '') return undefined
  const n = Number(value)
  return Number.isFinite(n) ? n : undefined
}
