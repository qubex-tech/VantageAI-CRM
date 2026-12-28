import { z } from 'zod'

export const IMM_CASE_TYPES = [
  'marriage_adjustment',
  'stokes',
  'naturalization',
  'i751',
] as const
export type ImmCaseType = (typeof IMM_CASE_TYPES)[number]

export const IMM_PLAYBOOK_IDS = [
  'marriage_i485',
  'stokes_solo',
  // Extensible next:
  'naturalization_n400',
  'i751',
] as const
export type ImmPlaybookId = (typeof IMM_PLAYBOOK_IDS)[number]

export const IMM_PARTY_ROLES = ['applicant', 'spouse', 'petitioner'] as const
export type ImmPartyRole = (typeof IMM_PARTY_ROLES)[number]

export const IMM_SESSION_MODES = ['practice', 'exam'] as const
export type ImmSessionMode = (typeof IMM_SESSION_MODES)[number]

export const IMM_OFFICER_STYLES = ['standard', 'probing'] as const
export type ImmOfficerStyle = (typeof IMM_OFFICER_STYLES)[number]

export const IMM_DISPOSITIONS = [
  'assign_another',
  'mark_ready',
  'schedule_live_prep',
] as const
export type ImmDisposition = (typeof IMM_DISPOSITIONS)[number]

export const factSheetSchema = z.object({
  applicantFullName: z.string().min(1),
  spouseFullName: z.string().optional().nullable(),
  petitionerFullName: z.string().optional().nullable(),
  howMet: z.string().optional().nullable(),
  relationshipStartDate: z.string().optional().nullable(),
  engagementDate: z.string().optional().nullable(),
  weddingDate: z.string().optional().nullable(),
  weddingLocation: z.string().optional().nullable(),
  currentAddress: z.string().optional().nullable(),
  priorAddresses: z.array(z.string()).optional().default([]),
  whoWakesFirst: z.string().optional().nullable(),
  whoCooks: z.string().optional().nullable(),
  sleepingArrangements: z.string().optional().nullable(),
  applicantEmployer: z.string().optional().nullable(),
  spouseEmployer: z.string().optional().nullable(),
  jointBankAccounts: z.boolean().optional().nullable(),
  fileTaxesJointly: z.boolean().optional().nullable(),
  childrenNamesAges: z.string().optional().nullable(),
  recentSharedActivity: z.string().optional().nullable(),
  travelHistoryNotes: z.string().optional().nullable(),
  eligibilityNotes: z.string().optional().nullable(),
  /** Key eligibility answers the officer may revisit (staff-confirmed only) */
  eligibilityAnswers: z
    .record(z.string(), z.union([z.string(), z.boolean(), z.null()]))
    .optional()
    .default({}),
})

export type ImmFactSheetData = z.infer<typeof factSheetSchema>

export const sequenceStepSchema = z.object({
  playbookId: z.enum(IMM_PLAYBOOK_IDS),
  mode: z.enum(IMM_SESSION_MODES),
  partyRole: z.enum(IMM_PARTY_ROLES),
  label: z.string().optional(),
})

export type ImmSequenceStep = z.infer<typeof sequenceStepSchema>

export const createMatterSchema = z.object({
  title: z.string().min(1).max(200),
  caseType: z.enum(IMM_CASE_TYPES).default('marriage_adjustment'),
  interviewDate: z.string().datetime().optional().nullable(),
  interviewOffice: z.string().max(200).optional().nullable(),
  interviewLanguage: z.string().max(20).default('en'),
  officerStyle: z.enum(IMM_OFFICER_STYLES).default('standard'),
  notes: z.string().max(5000).optional().nullable(),
  parties: z
    .array(
      z.object({
        role: z.enum(IMM_PARTY_ROLES),
        fullName: z.string().min(1).max(200),
        email: z.string().email().optional().nullable(),
        phone: z.string().max(40).optional().nullable(),
        preferredLanguage: z.string().max(20).default('en'),
      })
    )
    .min(1),
  factSheet: factSheetSchema,
  assignedSequence: z.array(sequenceStepSchema).optional(),
  confirmFactSheet: z.boolean().optional().default(true),
})

export const updateFactSheetSchema = z.object({
  data: factSheetSchema,
  confirm: z.boolean().optional().default(true),
})

export const createSessionsSchema = z.object({
  steps: z.array(sequenceStepSchema).min(1).optional(),
  voiceProvider: z.enum(['mock', 'retell']).optional().default('mock'),
})

export const reviewDispositionSchema = z.object({
  disposition: z.enum(IMM_DISPOSITIONS),
  attorneyNotes: z.string().max(5000).optional().nullable(),
})

export type TranscriptTurn = {
  speaker: 'officer' | 'client' | 'coach' | 'system'
  text: string
  atMs: number
  meta?: Record<string, unknown>
}

export type SessionEngineState = {
  questionIndex: number
  completedQuestionIds: string[]
  followUpPending?: {
    questionId: string
    reason: string
  } | null
  pausedForAttorney?: boolean
  pauseReason?: string | null
}

export type ClientFeedback = {
  pacingNotes: string[]
  clarityNotes: string[]
  fillerWordHints: string[]
  questionsToReview: string[]
  processReminders: string[]
  /** Never includes legal advice or approval predictions */
  disclaimer: string
}

export type AttorneyRubricArea = {
  id: string
  label: string
  score: number | null
  summary: string
  details: string[]
}

export type AttorneyReview = {
  readinessSummary: string
  readinessScore: number | null
  rubric: AttorneyRubricArea[]
  factSheetMismatches: Array<{
    field: string
    expected: string
    said: string
    questionId?: string
  }>
  unansweredQuestions: string[]
  adverseFactFlags: string[]
  legalAdviceFlags: string[]
  stokesCompare?: StokesComparePayload | null
  attorneyNotes?: string | null
}

export type StokesComparePayload = {
  leftPartyId: string
  rightPartyId: string
  leftSessionId: string
  rightSessionId: string
  pairs: Array<{
    questionId: string
    prompt: string
    leftAnswer: string | null
    rightAnswer: string | null
    aligned: boolean | null
  }>
}

export const CLIENT_FEEDBACK_DISCLAIMER =
  'This is practice coaching only. It is not legal advice and does not predict what USCIS will decide. Talk to your attorney about your case.'
