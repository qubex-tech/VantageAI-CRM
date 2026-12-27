import { formatPatientDisplayName, type PatientNameFields } from '@/lib/patient-name'

export type PatientSearchFields = PatientNameFields & {
  email?: string | null
  phone?: string | null
  primaryPhone?: string | null
  secondaryPhone?: string | null
}

/** Digits to match against stored phones when the query is a phone number. */
export function phoneSearchDigits(query: string): string | null {
  const trimmed = query.trim()
  if (!trimmed || /[a-z]/i.test(trimmed)) return null
  const digits = trimmed.replace(/\D/g, '')
  return digits.length >= 3 ? digits : null
}

export function patientSearchTokens(query: string): string[] {
  return query
    .trim()
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean)
}

export function formatPatientPhone(value?: string | null): string {
  if (!value) return ''
  const trimmed = value.trim()
  if (!trimmed) return ''
  const digits = trimmed.replace(/\D/g, '')
  const local = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits
  if (local.length === 10) {
    return `(${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6)}`
  }
  return trimmed
}

function phoneDigits(value?: string | null): string {
  return value ? value.replace(/\D/g, '') : ''
}

function fieldIncludes(value: string | null | undefined, token: string): boolean {
  return Boolean(value && value.toLowerCase().includes(token.toLowerCase()))
}

/** Client-side match used by directory and appointment search. */
export function patientMatchesSearch(patient: PatientSearchFields, query: string): boolean {
  const trimmed = query.trim()
  if (!trimmed) return true

  const digits = phoneSearchDigits(trimmed)
  if (digits) {
    const phones = [patient.primaryPhone, patient.phone, patient.secondaryPhone]
    if (phones.some((phone) => phoneDigits(phone).includes(digits) || (phone || '').includes(trimmed))) {
      return true
    }
  }

  const tokens = patientSearchTokens(trimmed)
  const displayName = formatPatientDisplayName(patient)
  return tokens.every((token) => {
    const tokenDigits = token.replace(/\D/g, '')
    return (
      fieldIncludes(displayName, token) ||
      fieldIncludes(patient.name, token) ||
      fieldIncludes(patient.firstName, token) ||
      fieldIncludes(patient.lastName, token) ||
      fieldIncludes(patient.email, token) ||
      fieldIncludes(patient.phone, token) ||
      fieldIncludes(patient.primaryPhone, token) ||
      fieldIncludes(patient.secondaryPhone, token) ||
      (tokenDigits.length >= 3 &&
        [patient.phone, patient.primaryPhone, patient.secondaryPhone].some((phone) =>
          phoneDigits(phone).includes(tokenDigits)
        ))
    )
  })
}
