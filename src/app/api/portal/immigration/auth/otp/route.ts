import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { cookies } from 'next/headers'
import { prisma } from '@/lib/db'
import {
  createOtpCode,
  getImmInviteCookieName,
} from '@/lib/immigration'

const schema = z.object({
  fullName: z.string().min(1),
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

    if (!account) {
      return NextResponse.json({ error: 'Invite expired or invalid' }, { status: 401 })
    }

    const nameOk =
      account.party.fullName.trim().toLowerCase() === body.fullName.trim().toLowerCase()
    if (!nameOk) {
      return NextResponse.json({ error: 'Name does not match the invited client' }, { status: 400 })
    }

    if (account.otpAttempts >= 8) {
      return NextResponse.json({ error: 'Too many attempts' }, { status: 429 })
    }

    const otp = createOtpCode()
    await prisma.immClientAccount.update({
      where: { id: account.id },
      data: {
        otpCode: otp,
        otpExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
        otpAttempts: { increment: 1 },
      },
    })

    // Dev / demo: return OTP in response when no SMS provider is wired for immigration
    const exposeOtp =
      process.env.NODE_ENV !== 'production' ||
      process.env.IMM_REHEARSAL_EXPOSE_OTP === 'true'

    return NextResponse.json({
      ok: true,
      ...(exposeOtp ? { otp, demo: true } : {}),
      message: exposeOtp
        ? 'Demo OTP issued (immigration rehearsal).'
        : 'If this invite is valid, a code was sent.',
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Validation error' }, { status: 400 })
    }
    return NextResponse.json({ error: 'Failed to send OTP' }, { status: 500 })
  }
}
