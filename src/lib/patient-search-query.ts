import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { patientSearchTokens, phoneSearchDigits } from '@/lib/patient-search'

function tokenClause(token: string): Prisma.PatientWhereInput {
  return {
    OR: [
      { name: { contains: token, mode: 'insensitive' } },
      { firstName: { contains: token, mode: 'insensitive' } },
      { lastName: { contains: token, mode: 'insensitive' } },
      { preferredName: { contains: token, mode: 'insensitive' } },
      { email: { contains: token, mode: 'insensitive' } },
      { phone: { contains: token } },
      { primaryPhone: { contains: token } },
      { secondaryPhone: { contains: token } },
    ],
  }
}

async function patientIdsMatchingPhoneDigits(practiceId: string, digits: string): Promise<string[]> {
  const pattern = `%${digits}%`
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id
    FROM patients
    WHERE "practiceId" = ${practiceId}
      AND "deletedAt" IS NULL
      AND (
        regexp_replace(coalesce("primaryPhone", ''), '[^0-9]', '', 'g') LIKE ${pattern}
        OR regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g') LIKE ${pattern}
        OR regexp_replace(coalesce("secondaryPhone", ''), '[^0-9]', '', 'g') LIKE ${pattern}
      )
    LIMIT 100
  `
  return rows.map((row) => row.id)
}

/** Practice patient search: every name token must match, and formatted phones match by digits. */
export async function patientSearchWhere(
  practiceId: string,
  search: string
): Promise<Prisma.PatientWhereInput | undefined> {
  const trimmed = search.trim()
  if (!trimmed) return undefined

  const tokens = patientSearchTokens(trimmed)
  const digits = phoneSearchDigits(trimmed)
  const phoneIds = digits ? await patientIdsMatchingPhoneDigits(practiceId, digits) : []

  const textMatch: Prisma.PatientWhereInput = tokens.length > 0 ? { AND: tokens.map(tokenClause) } : {}

  if (phoneIds.length === 0) return textMatch

  return {
    OR: [textMatch, { id: { in: phoneIds } }],
  }
}

export function patientSearchOrderBy(search: string): Prisma.PatientOrderByWithRelationInput[] | Prisma.PatientOrderByWithRelationInput {
  if (!search.trim()) return { createdAt: 'desc' }
  return [{ lastName: 'asc' }, { firstName: 'asc' }, { name: 'asc' }]
}
