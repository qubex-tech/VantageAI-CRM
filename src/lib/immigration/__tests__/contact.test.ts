import { describe, expect, it } from 'vitest'
import {
  chooseOtpChannel,
  maskEmail,
  maskPhone,
  mergePartyAndCrmContact,
  pickCrmPatientContact,
} from '../contact'

describe('immigration CRM contact resolution', () => {
  it('fills missing party contact from a unique CRM name match', () => {
    const crm = pickCrmPatientContact(
      [
        {
          id: 'p1',
          name: 'Shahid Afridi',
          email: 'shahid@example.com',
          phone: '3125550199',
          primaryPhone: null,
          secondaryPhone: null,
        },
      ],
      'Shahid Afridi'
    )
    expect(crm?.email).toBe('shahid@example.com')
    const merged = mergePartyAndCrmContact({
      partyEmail: null,
      partyPhone: null,
      crmEmail: crm?.email,
      crmPhone: crm?.phone,
      crmPatientId: crm?.patientId,
    })
    expect(merged.source).toBe('crm')
    expect(chooseOtpChannel(merged)?.channel).toBe('sms')
  })

  it('does not guess when multiple CRM patients match the name', () => {
    const crm = pickCrmPatientContact(
      [
        { id: 'a', name: 'Shahid Afridi', email: 'a@example.com', phone: '1' },
        { id: 'b', name: 'Shahid Afridi', email: 'b@example.com', phone: '2' },
      ],
      'Shahid Afridi'
    )
    expect(crm).toBeNull()
  })

  it('masks destinations shown to the client', () => {
    expect(maskEmail('shahid@example.com')).toBe('s***@example.com')
    expect(maskPhone('3125550199')).toBe('***-***-0199')
  })
})
