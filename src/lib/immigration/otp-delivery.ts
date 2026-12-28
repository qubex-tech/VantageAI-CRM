import { prisma } from '@/lib/db'
import { getResendClient } from '@/lib/resend'
import { getSmsClient } from '@/lib/sms'
import type { ImmContactChannel } from './contact'

/**
 * Deliver a rehearsal login code with the practice CRM email/SMS providers.
 */
export async function sendImmRehearsalOtp(opts: {
  practiceId: string
  channel: ImmContactChannel
  recipient: string
  code: string
}): Promise<boolean> {
  const practice = await prisma.practice.findUnique({
    where: { id: opts.practiceId },
    select: { name: true },
  })
  const firmName = practice?.name || 'Your law firm'

  try {
    if (opts.channel === 'email') {
      const resendClient = await getResendClient(opts.practiceId)
      const result = await resendClient.sendEmail({
        to: opts.recipient,
        subject: `${firmName} - Interview rehearsal login code`,
        htmlContent: `
          <p>Hello,</p>
          <p>Your interview rehearsal login code is:</p>
          <p style="font-size:28px;font-weight:bold;letter-spacing:6px;">${opts.code}</p>
          <p>This code expires in 15 minutes. This is practice only — not USCIS and not legal advice.</p>
          <p>If you did not request this, contact ${firmName}.</p>
        `,
        textContent: `Your interview rehearsal login code is ${opts.code}. It expires in 15 minutes.`,
      })
      return Boolean(result.success)
    }

    const smsClient = await getSmsClient(opts.practiceId)
    const result = await smsClient.sendSms({
      to: opts.recipient,
      body: `${firmName}: your interview rehearsal code is ${opts.code}. It expires in 15 minutes.`,
    })
    return Boolean(result.success)
  } catch (error) {
    console.error('Failed to send immigration rehearsal OTP', error)
    return false
  }
}
