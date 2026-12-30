import { describe, expect, it } from 'vitest'
import {
  formatPatientPhone,
  patientMatchesSearch,
  patientSearchTokens,
  phoneSearchDigits,
} from '@/lib/patient-search'

describe('phoneSearchDigits', () => {
  it('reads digits from formatted phone queries', () => {
    expect(phoneSearchDigits('(832) 949-3199')).toBe('8329493199')
    expect(phoneSearchDigits('8329493199')).toBe('8329493199')
    expect(phoneSearchDigits('+1 832 949 3199')).toBe('18329493199')
  })

  it('ignores name queries', () => {
    expect(phoneSearchDigits('Brooke')).toBeNull()
    expect(phoneSearchDigits('Brooke 832')).toBeNull()
    expect(phoneSearchDigits('12')).toBeNull()
  })
})

describe('patientMatchesSearch', () => {
  const brooke = {
    name: 'Tigner Brooke',
    firstName: 'Brooke',
    lastName: 'Tigner',
    primaryPhone: '+1(832)-949-3199',
    phone: '8329493199',
    email: 'brooke@example.com',
  }

  it('matches a first name and a full name across separate fields', () => {
    expect(patientMatchesSearch(brooke, 'Brooke')).toBe(true)
    expect(patientMatchesSearch(brooke, 'Brooke Tigner')).toBe(true)
    expect(patientMatchesSearch(brooke, 'Tigner')).toBe(true)
  })

  it('matches a phone query against a differently formatted stored number', () => {
    expect(patientMatchesSearch(brooke, '8329493199')).toBe(true)
    expect(patientMatchesSearch(brooke, '949-3199')).toBe(true)
    expect(patientMatchesSearch(brooke, '4094665360')).toBe(false)
  })

  it('matches email', () => {
    expect(patientMatchesSearch(brooke, 'brooke@')).toBe(true)
  })
})

describe('formatPatientPhone', () => {
  it('formats US numbers the same way regardless of stored punctuation', () => {
    expect(formatPatientPhone('+1(832)-949-3199')).toBe('(832) 949-3199')
    expect(formatPatientPhone('4094665360')).toBe('(409) 466-5360')
    expect(formatPatientPhone('5038108131')).toBe('(503) 810-8131')
  })
})

describe('patientSearchTokens', () => {
  it('splits a full name into tokens', () => {
    expect(patientSearchTokens('  Brooke   Tigner ')).toEqual(['Brooke', 'Tigner'])
  })
})
