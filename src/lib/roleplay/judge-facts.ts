/**
 * Scoring facts for the staff voice trial.
 * The live character must never receive this object.
 */

export const TRIAL_JUDGE_FACTS = {
  applicantFullName: 'Maria Lopez',
  spouseFullName: 'Daniel Lopez',
  weddingDate: 'July 14, 2021',
  weddingPlace: 'the courthouse',
  frontDoorColor: 'blue',
  jointBankAccounts: true,
  fileTaxesJointly: true,
} as const

export const TRIAL_JUDGE_FACT_STRINGS = [
  TRIAL_JUDGE_FACTS.weddingDate,
  TRIAL_JUDGE_FACTS.frontDoorColor,
  'July 14',
  '14 de julio de 2021',
] as const
