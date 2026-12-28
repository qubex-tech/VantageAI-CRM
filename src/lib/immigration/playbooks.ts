import type { ImmFactSheetData, ImmPlaybookId } from './types'

export type PlaybookQuestion = {
  id: string
  topic: string
  prompt: string
  /** Fact-sheet field(s) used for consistency checks */
  factFields?: Array<keyof ImmFactSheetData>
  /** Soft expected answer type for scoring */
  expect?: 'open' | 'date' | 'yes_no' | 'name' | 'address'
  required?: boolean
}

export type ImmPlaybook = {
  id: ImmPlaybookId
  label: string
  description: string
  /** Extensible case types this playbook supports */
  caseTypes: string[]
  opening: string
  closing: string
  questions: PlaybookQuestion[]
}

const MARRIAGE_QUESTIONS: PlaybookQuestion[] = [
  {
    id: 'identity_name',
    topic: 'Identity',
    prompt: 'Please state your full legal name.',
    factFields: ['applicantFullName'],
    expect: 'name',
    required: true,
  },
  {
    id: 'spouse_name',
    topic: 'Identity',
    prompt: 'What is your spouse’s full legal name?',
    factFields: ['spouseFullName'],
    expect: 'name',
    required: true,
  },
  {
    id: 'how_met',
    topic: 'Relationship timeline',
    prompt: 'How and when did you first meet your spouse?',
    factFields: ['howMet', 'relationshipStartDate'],
    expect: 'open',
    required: true,
  },
  {
    id: 'became_romantic',
    topic: 'Relationship timeline',
    prompt: 'When did the relationship become romantic?',
    factFields: ['relationshipStartDate'],
    expect: 'date',
  },
  {
    id: 'proposal',
    topic: 'Relationship timeline',
    prompt: 'Who proposed, and where?',
    factFields: ['engagementDate'],
    expect: 'open',
  },
  {
    id: 'wedding',
    topic: 'Wedding',
    prompt: 'When and where did you get married?',
    factFields: ['weddingDate', 'weddingLocation'],
    expect: 'open',
    required: true,
  },
  {
    id: 'current_address',
    topic: 'Home life',
    prompt: 'Where do you currently live together?',
    factFields: ['currentAddress'],
    expect: 'address',
    required: true,
  },
  {
    id: 'home_layout',
    topic: 'Home life',
    prompt: 'Describe your home briefly — house or apartment, and how many bedrooms.',
    factFields: ['sleepingArrangements'],
    expect: 'open',
  },
  {
    id: 'daily_routine',
    topic: 'Daily life',
    prompt: 'Who usually wakes up first, and who cooks?',
    factFields: ['whoWakesFirst', 'whoCooks'],
    expect: 'open',
  },
  {
    id: 'work',
    topic: 'Employment',
    prompt: 'Where do you work, and where does your spouse work?',
    factFields: ['applicantEmployer', 'spouseEmployer'],
    expect: 'open',
  },
  {
    id: 'finances',
    topic: 'Finances',
    prompt: 'Do you have joint bank accounts, and do you file taxes together?',
    factFields: ['jointBankAccounts', 'fileTaxesJointly'],
    expect: 'yes_no',
  },
  {
    id: 'recent_activity',
    topic: 'Shared life',
    prompt: 'What is something you did together recently?',
    factFields: ['recentSharedActivity'],
    expect: 'open',
  },
  {
    id: 'children',
    topic: 'Family',
    prompt: 'Do you have children together or from prior relationships living with you?',
    factFields: ['childrenNamesAges'],
    expect: 'open',
  },
  {
    id: 'travel',
    topic: 'Travel',
    prompt: 'Have you traveled outside the United States since filing? If so, when and where?',
    factFields: ['travelHistoryNotes'],
    expect: 'open',
  },
]

export const PLAYBOOKS: Record<ImmPlaybookId, ImmPlaybook> = {
  marriage_i485: {
    id: 'marriage_i485',
    label: 'Marriage-based adjustment (I-130 / I-485)',
    description:
      'USCIS-style marriage interview covering relationship timeline, daily life, finances, and form consistency.',
    caseTypes: ['marriage_adjustment', 'stokes'],
    opening:
      'Good morning. I am going to place you under oath and ask questions about your application and your marriage. Please answer in your own words. If you do not remember something, say so.',
    closing:
      'That concludes this practice interview. Remember: this was practice only. Your attorney will review the session.',
    questions: MARRIAGE_QUESTIONS,
  },
  stokes_solo: {
    id: 'stokes_solo',
    label: 'Stokes interview (solo spouse)',
    description:
      'Separated-spouse questioning with detailed home and routine probes for attorney side-by-side comparison.',
    caseTypes: ['stokes', 'marriage_adjustment'],
    opening:
      'This is a Stokes-style practice round. You will answer alone, without looking to your spouse. Stay calm and answer only what you know.',
    closing:
      'End of Stokes practice round. Your attorney will compare answers side by side with your spouse’s session.',
    questions: [
      ...MARRIAGE_QUESTIONS,
      {
        id: 'stokes_door_color',
        topic: 'Home detail',
        prompt: 'What color is the front door of your home?',
        expect: 'open',
      },
      {
        id: 'stokes_bedroom',
        topic: 'Home detail',
        prompt: 'What is on the walls or nightstands in your bedroom?',
        factFields: ['sleepingArrangements'],
        expect: 'open',
      },
      {
        id: 'stokes_last_meal',
        topic: 'Daily life',
        prompt: 'What did you and your spouse eat for dinner last night?',
        factFields: ['recentSharedActivity'],
        expect: 'open',
      },
      {
        id: 'stokes_alarm',
        topic: 'Daily life',
        prompt: 'What time does each of you usually leave for work?',
        factFields: ['whoWakesFirst', 'applicantEmployer', 'spouseEmployer'],
        expect: 'open',
      },
    ],
  },
  naturalization_n400: {
    id: 'naturalization_n400',
    label: 'Naturalization (N-400) — coming next',
    description: 'Placeholder playbook architecture for N-400 history, English, and civics.',
    caseTypes: ['naturalization'],
    opening: 'Naturalization rehearsal is not enabled in v1.',
    closing: 'Naturalization rehearsal is not enabled in v1.',
    questions: [],
  },
  i751: {
    id: 'i751',
    label: 'I-751 removal of conditions — coming next',
    description: 'Placeholder playbook architecture for I-751 joint and waiver interviews.',
    caseTypes: ['i751'],
    opening: 'I-751 rehearsal is not enabled in v1.',
    closing: 'I-751 rehearsal is not enabled in v1.',
    questions: [],
  },
}

export function getPlaybook(id: ImmPlaybookId): ImmPlaybook {
  const playbook = PLAYBOOKS[id]
  if (!playbook) {
    throw new Error(`Unknown playbook: ${id}`)
  }
  return playbook
}

export function listActivePlaybooks(): ImmPlaybook[] {
  return [PLAYBOOKS.marriage_i485, PLAYBOOKS.stokes_solo]
}

export function defaultSequenceForMarriage(): Array<{
  playbookId: ImmPlaybookId
  mode: 'practice' | 'exam'
  partyRole: 'applicant' | 'spouse'
  label: string
}> {
  return [
    {
      playbookId: 'marriage_i485',
      mode: 'practice',
      partyRole: 'applicant',
      label: 'Applicant practice round',
    },
    {
      playbookId: 'marriage_i485',
      mode: 'exam',
      partyRole: 'applicant',
      label: 'Applicant exam round',
    },
    {
      playbookId: 'stokes_solo',
      mode: 'exam',
      partyRole: 'applicant',
      label: 'Stokes — applicant solo',
    },
    {
      playbookId: 'stokes_solo',
      mode: 'exam',
      partyRole: 'spouse',
      label: 'Stokes — spouse solo',
    },
  ]
}
