import { patientNameMatches } from '@/lib/name-matching'

export type ImmContactChannel = 'sms' | 'email'

export type ImmResolvedContact = {
  email: string | null
  phone: string | null
  source: 'party' | 'crm' | 'mixed' | 'none'
  crmPatientId: string | null
}

function cleanEmail(value: string | null | undefined): string | null {
  const email = value?.trim().toLowerCase() || ''
  return email.includes('@') ? email : null
}

function cleanPhone(value: string | null | undefined): string | null {
  const raw = value?.trim() || ''
  const digits = raw.replace(/[^\d+]/g, '')
  return digits.replace(/\D/g, '').length >= 7 ? raw : null
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@')
  if (!domain) return '***'
  const visible = local.slice(0, 1)
  return `${visible}***@${domain}`
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  const last4 = digits.slice(-4) || '****'
  return `***-***-${last4}`
}

export function pickCrmPatientContact(
  patients: Array<{
    id: string
    name?: string | null
    firstName?: string | null
    lastName?: string | null
    preferredName?: string | null
    email?: string | null
    phone?: string | null
    primaryPhone?: string | null
    secondaryPhone?: string | null
  }>,
  fullName: string
): { patientId: string; email: string | null; phone: string | null } | null {
  const matches = patients.filter((patient) => patientNameMatches(patient, fullName))
  if (matches.length !== 1) return null
  const patient = matches[0]
  return {
    patientId: patient.id,
    email: cleanEmail(patient.email),
    phone:
      cleanPhone(patient.primaryPhone) ||
      cleanPhone(patient.phone) ||
      cleanPhone(patient.secondaryPhone),
  }
}

export function mergePartyAndCrmContact(opts: {
  partyEmail?: string | null
  partyPhone?: string | null
  crmEmail?: string | null
  crmPhone?: string | null
  crmPatientId?: string | null
}): ImmResolvedContact {
  const partyEmail = cleanEmail(opts.partyEmail)
  const partyPhone = cleanPhone(opts.partyPhone)
  const crmEmail = cleanEmail(opts.crmEmail)
  const crmPhone = cleanPhone(opts.crmPhone)
  const email = partyEmail || crmEmail
  const phone = partyPhone || crmPhone

  let source: ImmResolvedContact['source'] = 'none'
  if (partyEmail || partyPhone) {
    source = (!partyEmail && crmEmail) || (!partyPhone && crmPhone) ? 'mixed' : 'party'
  } else if (crmEmail || crmPhone) {
    source = 'crm'
  }

  return {
    email,
    phone,
    source,
    crmPatientId: opts.crmPatientId || null,
  }
}

export async function resolveImmPartyContact(opts: {
  practiceId: string
  fullName: string
  email?: string | null
  phone?: string | null
}): Promise<ImmResolvedContact> {
  const partyOnly = mergePartyAndCrmContact({
    partyEmail: opts.email,
    partyPhone: opts.phone,
  })
  if (partyOnly.email && partyOnly.phone) return partyOnly

  const { prisma } = await import('@/lib/db')
  const lastName = opts.fullName.trim().split(/\s+/).slice(-1)[0] || opts.fullName
  const candidates = await prisma.patient.findMany({
    where: {
      practiceId: opts.practiceId,
      deletedAt: null,
      OR: [
        { name: { contains: lastName, mode: 'insensitive' } },
        { lastName: { contains: lastName, mode: 'insensitive' } },
        { firstName: { contains: opts.fullName.trim().split(/\s+/)[0] || lastName, mode: 'insensitive' } },
      ],
    },
    select: {
      id: true,
      name: true,
      firstName: true,
      lastName: true,
      preferredName: true,
      email: true,
      phone: true,
      primaryPhone: true,
      secondaryPhone: true,
    },
    take: 25,
  })

  const crm = pickCrmPatientContact(candidates, opts.fullName)
  return mergePartyAndCrmContact({
    partyEmail: opts.email,
    partyPhone: opts.phone,
    crmEmail: crm?.email,
    crmPhone: crm?.phone,
    crmPatientId: crm?.patientId,
  })
}

export function chooseOtpChannel(contact: ImmResolvedContact): {
  channel: ImmContactChannel
  recipient: string
  masked: string
} | null {
  if (contact.phone) {
    return { channel: 'sms', recipient: contact.phone, masked: maskPhone(contact.phone) }
  }
  if (contact.email) {
    return { channel: 'email', recipient: contact.email, masked: maskEmail(contact.email) }
  }
  return null
}
