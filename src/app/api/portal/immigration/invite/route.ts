import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { prisma } from '@/lib/db'
import { getImmInviteCookieName } from '@/lib/immigration'

/**
 * Validates invite token and sets short-lived invite cookie, then redirects to auth.
 */
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token')
  const sessionId = req.nextUrl.searchParams.get('sessionId')
  const nextPath = req.nextUrl.searchParams.get('next')

  if (!token) {
    return NextResponse.redirect(new URL('/portal/rehearsal?error=missing_token', req.url))
  }

  const account = await prisma.immClientAccount.findFirst({
    where: {
      inviteToken: token,
      inviteTokenExpiresAt: { gt: new Date() },
    },
    include: { party: true },
  })

  if (!account) {
    return NextResponse.redirect(new URL('/portal/rehearsal?error=invalid_invite', req.url))
  }

  const cookieStore = await cookies()
  cookieStore.set(getImmInviteCookieName(), token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 15 * 60,
  })

  const dest = new URL('/portal/rehearsal/auth', req.url)
  if (sessionId) dest.searchParams.set('sessionId', sessionId)
  if (nextPath?.startsWith('/portal/roleplay')) dest.searchParams.set('next', nextPath)
  dest.searchParams.set('party', account.party.fullName)
  return NextResponse.redirect(dest)
}
