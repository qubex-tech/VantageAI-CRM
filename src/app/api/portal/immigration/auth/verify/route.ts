import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { cookies } from 'next/headers'
import { prisma } from '@/lib/db'
import {
  getImmInviteCookieName,
  getImmSessionCookieName,
} from '@/lib/immigration'

const schema = z.object({
  otp: z.string().min(4).max(8),
})

export async function POST(req: NextRequest) {
  try {
    const cookieStore = await cookies()
    const inviteToken = cookieStore.get(getImmInviteCookieName())?.value
    if (!inviteToken) {
      return NextResponse.json({ error: 'Invite required' }, { status: 401 })
    }

    const body = schema.parse(await req.json())
    const account = await prisma.immClientAccount.findFirst({
      where: {
        inviteToken,
        inviteTokenExpiresAt: { gt: new Date() },
      },
      include: { party: true },
    })

    if (!account || !account.otpCode || !account.otpExpiresAt) {
      return NextResponse.json({ error: 'OTP not found' }, { status: 400 })
    }
    if (account.otpExpiresAt < new Date()) {
      return NextResponse.json({ error: 'OTP expired' }, { status: 400 })
    }
    if (account.otpCode !== body.otp.trim()) {
      return NextResponse.json({ error: 'Invalid code' }, { status: 400 })
    }

    await prisma.immClientAccount.update({
      where: { id: account.id },
      data: {
        otpCode: null,
        otpExpiresAt: null,
        otpAttempts: 0,
        lastLoginAt: new Date(),
      },
    })

    const sessionValue = `${account.partyId}:${account.practiceId}:${account.id}:${Date.now()}`
    cookieStore.set(getImmSessionCookieName(), sessionValue, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 7 * 24 * 60 * 60,
    })
    cookieStore.delete(getImmInviteCookieName())

    return NextResponse.json({
      ok: true,
      partyId: account.partyId,
      practiceId: account.practiceId,
      partyName: account.party.fullName,
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Validation error' }, { status: 400 })
    }
    return NextResponse.json({ error: 'Failed to verify OTP' }, { status: 500 })
  }
}
