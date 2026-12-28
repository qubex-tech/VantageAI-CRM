import { prisma } from '@/lib/db'
import { normalizePhoneToE164 } from '@/lib/curogram'
import { getResendClient } from '@/lib/resend'
import { getActiveSmsProvider, getSmsClient } from '@/lib/sms'
import type { ImmContactChannel } from './contact'

export type ImmOtpSendResult = {
  ok: boolean
  error?: string
}

async function sendPlatformEmail(opts: {
  to: string
  subject: string
  html: string
  text: string
}): Promise<ImmOtpSendResult> {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    return { ok: false, error: 'No email provider is configured' }
  }

  const from =
    process.env.RESEND_FROM_EMAIL ??
    process.env.SENDGRID_FROM_EMAIL ??
    'noreply@getvantage.tech'

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [opts.to],
      subject: opts.subject,
      html: opts.html,
      text: opts.text,
    }),
  })

  if (!response.ok) {
    const body = await response.text().catch(() => '')
    return { ok: false, error: body || `Email provider returned ${response.status}` }
  }
  return { ok: true }
}

/**
 * Deliver a rehearsal login code with the practice CRM email/SMS providers,
 * falling back to the platform Resend key when the practice has no email integration.
 */
export async function sendImmRehearsalOtp(opts: {
  practiceId: string
  channel: ImmContactChannel
  recipient: string
  code: string
}): Promise<ImmOtpSendResult> {
  const practice = await prisma.practice.findUnique({
    where: { id: opts.practiceId },
    select: { name: true },
  })
  const firmName = practice?.name || 'Your firm'
  const subject = `${firmName} - Interview rehearsal login code`
  const text = `Your interview rehearsal login code is ${opts.code}. It expires in 15 minutes.`
  const html = `
    <p>Hello,</p>
    <p>Your interview rehearsal login code is:</p>
    <p style="font-size:28px;font-weight:bold;letter-spacing:6px;">${opts.code}</p>
    <p>This code expires in 15 minutes. This is practice only — not USCIS and not legal advice.</p>
    <p>If you did not request this, contact ${firmName}.</p>
  `

  try {
    if (opts.channel === 'email') {
      try {
        const resendClient = await getResendClient(opts.practiceId)
        const result = await resendClient.sendEmail({
          to: opts.recipient,
          subject,
          htmlContent: html,
          textContent: text,
        })
        if (result.success) return { ok: true }
        console.error('Practice email OTP failed', result.error)
      } catch (error) {
        console.error('Practice email OTP unavailable', error)
      }
      return sendPlatformEmail({
        to: opts.recipient,
        subject,
        html,
        text,
      })
    }

    const provider = await getActiveSmsProvider(opts.practiceId)
    if (!provider) {
      return { ok: false, error: 'No SMS provider is configured for this practice' }
    }

    const to = normalizePhoneToE164(opts.recipient) || opts.recipient
    const smsClient = await getSmsClient(opts.practiceId)
    const result = await smsClient.sendSms({
      to,
      body: `${firmName}: your interview rehearsal code is ${opts.code}. It expires in 15 minutes.`,
    })
    if (!result.success) {
      return { ok: false, error: result.error || 'SMS send failed' }
    }
    return { ok: true }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'OTP send failed'
    console.error('Failed to send immigration rehearsal OTP', error)
    return { ok: false, error: message }
  }
}
