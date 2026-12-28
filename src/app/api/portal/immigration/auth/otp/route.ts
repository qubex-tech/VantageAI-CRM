import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { cookies } from 'next/headers'
import { prisma } from '@/lib/db'
import { getActiveSmsProvider } from '@/lib/sms'
import {
  chooseOtpChannel,
  createOtpCode,
  getImmInviteCookieName,
  maskEmail,
  resolveImmPartyContact,
  sendImmRehearsalOtp,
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

    const contact = await resolveImmPartyContact({
      practiceId: account.practiceId,
      fullName: account.party.fullName,
      email: account.party.email,
      phone: account.party.phone,
    })
    let destination = chooseOtpChannel(contact)
    if (destination?.channel === 'sms' && contact.email) {
      const smsProvider = await getActiveSmsProvider(account.practiceId)
      if (!smsProvider) {
        destination = {
          channel: 'email',
          recipient: contact.email,
          masked: maskEmail(contact.email),
        }
      }
    }
    if (!destination) {
      return NextResponse.json(
        {
          error:
            'No email or phone is on file for this client. Ask your firm to add contact details in the CRM or on the matter.',
        },
        { status: 400 }
      )
    }

    // Persist CRM contact onto the party when the matter record was missing it.
    if (
      (contact.source === 'crm' || contact.source === 'mixed') &&
      ((contact.email && !account.party.email) || (contact.phone && !account.party.phone))
    ) {
      await prisma.immParty.update({
        where: { id: account.partyId },
        data: {
          ...(contact.email && !account.party.email ? { email: contact.email } : {}),
          ...(contact.phone && !account.party.phone ? { phone: contact.phone } : {}),
        },
      })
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

    const sent = await sendImmRehearsalOtp({
      practiceId: account.practiceId,
      channel: destination.channel,
      recipient: destination.recipient,
      code: otp,
    })

    // If SMS fails and an email is on file, fall back to email.
    let channel = destination.channel
    let masked = destination.masked
    let delivered = sent.ok
    if (!sent.ok) {
      console.error('Immigration rehearsal OTP primary send failed', {
        channel: destination.channel,
        error: sent.error,
      })
    }
    if (!sent.ok && destination.channel === 'sms' && contact.email) {
      const emailSend = await sendImmRehearsalOtp({
        practiceId: account.practiceId,
        channel: 'email',
        recipient: contact.email,
        code: otp,
      })
      if (emailSend.ok) {
        delivered = true
        channel = 'email'
        masked = maskEmail(contact.email)
      } else {
        console.error('Immigration rehearsal OTP email fallback failed', emailSend.error)
      }
    }

    if (!delivered) {
      await prisma.immClientAccount.update({
        where: { id: account.id },
        data: { otpCode: null, otpExpiresAt: null },
      })
      const error =
        destination.channel === 'sms' && !contact.email
          ? 'Could not send a text to the phone on file. Ask your firm to check SMS setup or add an email.'
          : 'Could not send the login code by text or email. Ask your firm to check email/SMS setup.'
      return NextResponse.json({ error }, { status: 502 })
    }

    return NextResponse.json({
      ok: true,
      channel,
      destination: masked,
      message:
        channel === 'sms'
          ? `A code was sent by text to ${masked}.`
          : `A code was sent by email to ${masked}.`,
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Validation error' }, { status: 400 })
    }
    return NextResponse.json({ error: 'Failed to send OTP' }, { status: 500 })
  }
}
