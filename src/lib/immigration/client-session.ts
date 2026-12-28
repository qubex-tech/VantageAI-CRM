import { cookies } from 'next/headers'
import { prisma } from '@/lib/db'
import { randomBytes } from 'crypto'

const SESSION_COOKIE = 'imm_portal_session'
const INVITE_COOKIE = 'imm_portal_invite'

export function getImmSessionCookieName() {
  return SESSION_COOKIE
}

export function getImmInviteCookieName() {
  return INVITE_COOKIE
}

export async function getImmClientSession(): Promise<{
  partyId: string
  practiceId: string
  accountId: string
} | null> {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get(SESSION_COOKIE)?.value
    if (!token) return null

    const [partyId, practiceId, accountId] = token.split(':')
    if (!partyId || !practiceId || !accountId) return null

    const account = await prisma.immClientAccount.findFirst({
      where: { id: accountId, partyId, practiceId },
    })
    if (!account) return null

    return { partyId, practiceId, accountId }
  } catch {
    return null
  }
}

export async function requireImmClientSession() {
  const session = await getImmClientSession()
  if (!session) throw new Error('Unauthorized')
  return session
}

export function createInviteToken(): string {
  return randomBytes(32).toString('hex')
}

export function createOtpCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000))
}

export function buildImmPortalOrigin(practice?: { slug?: string | null } | null): string {
  const envOrigin =
    process.env.NEXT_PUBLIC_PORTAL_ORIGIN ||
    process.env.PORTAL_ORIGIN ||
    process.env.NEXT_PUBLIC_PORTAL_BASE_URL
  if (envOrigin) return envOrigin.replace(/\/$/, '')
  if (practice?.slug) return `https://${practice.slug}.portal.getvantage.tech`
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  return 'http://localhost:3000'
}

export function buildImmInviteUrl(opts: {
  token: string
  practice?: { slug?: string | null } | null
  sessionId?: string
}): string {
  const origin = buildImmPortalOrigin(opts.practice)
  const url = new URL('/portal/rehearsal/invite', origin)
  url.searchParams.set('token', opts.token)
  if (opts.sessionId) url.searchParams.set('sessionId', opts.sessionId)
  return url.toString()
}
