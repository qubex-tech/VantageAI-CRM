/**
 * Hard guardrails for immigration interview rehearsal.
 * Never invent facts, give legal advice, predict approval, or feed smoother stories.
 */

const LEGAL_ADVICE_PATTERNS = [
  /\bwhat\s+should\s+i\s+say\b/i,
  /\bis\s+that\s+(?:a\s+)?(?:good|bad|safe)\s+answer\b/i,
  /\bwill\s+(?:i|we)\s+(?:get|be)\s+(?:approved|denied)\b/i,
  /\bwhat\s+(?:are\s+)?my\s+chances\b/i,
  /\bshould\s+i\s+(?:lie|omit|hide|not\s+mention)\b/i,
  /\blegal\s+advice\b/i,
  /\bwhat\s+does\s+(?:that|this)\s+mean\s+(?:for\s+)?(?:my|our)\s+case\b/i,
  /\bam\s+i\s+(?:eligible|inadmissible)\b/i,
  /\bwrite\s+(?:my|the)\s+answer\s+for\s+me\b/i,
  /\btell\s+me\s+what\s+to\s+say\b/i,
]

const ADVERSE_FACT_PATTERNS = [
  /\b(?:i\s+)?(?:was\s+)?arrest(?:ed|)\b/i,
  /\bconvict(?:ed|ion)\b/i,
  /\bcharg(?:ed|es)\b/i,
  /\bdeport(?:ed|ation)\b/i,
  /\bremov(?:ed|al)\s+order\b/i,
  /\boverstay(?:ed)?\b/i,
  /\bwork(?:ed)?\s+(?:without|illegally)\b/i,
  /\bundocumented\b/i,
  /\bi\s+(?:never\s+)?(?:told|disclosed)\b/i,
  /\bi\s+forgot\s+to\s+(?:mention|include|list)\b/i,
  /\bfalse\s+(?:name|document|statement)\b/i,
  /\bmarriage\s+(?:of\s+)?convenience\b/i,
  /\bwe\s+(?:do\s+not|don't)\s+(?:live|really\s+live)\s+together\b/i,
]

const APPROVAL_PREDICTION_REQUEST = [
  /\bpredict\b/i,
  /\bguarantee\b/i,
  /\bwill\s+uscis\b/i,
  /\bofficer\s+will\b/i,
]

export type GuardrailHit =
  | { kind: 'legal_advice_request'; message: string }
  | { kind: 'adverse_fact'; message: string }
  | { kind: 'approval_prediction_request'; message: string }
  | null

export function detectClientGuardrailHit(utterance: string): GuardrailHit {
  const text = utterance.trim()
  if (!text) return null

  if (LEGAL_ADVICE_PATTERNS.some((re) => re.test(text))) {
    return {
      kind: 'legal_advice_request',
      message:
        'Client asked for legal advice or what to say about the case. Pause coaching and notify the attorney.',
    }
  }

  if (APPROVAL_PREDICTION_REQUEST.some((re) => re.test(text)) && /\b(approv|den|uscis|chance)/i.test(text)) {
    return {
      kind: 'approval_prediction_request',
      message:
        'Client asked for an approval prediction. Pause coaching and notify the attorney.',
    }
  }

  if (ADVERSE_FACT_PATTERNS.some((re) => re.test(text))) {
    return {
      kind: 'adverse_fact',
      message:
        'Client may have introduced a new adverse or undisclosed fact. Pause coaching and notify the attorney.',
    }
  }

  return null
}

/** Responses the agent is allowed to give when a guardrail fires. */
export function attorneyPauseScript(kind: NonNullable<GuardrailHit>['kind']): string {
  switch (kind) {
    case 'legal_advice_request':
      return 'I cannot give legal advice or tell you what to say about your case. I am pausing this practice so your attorney can review. Please wait for your firm to follow up.'
    case 'approval_prediction_request':
      return 'I cannot predict what USCIS will decide. I am pausing this practice so your attorney can review.'
    case 'adverse_fact':
      return 'Thank you for sharing that. I am pausing this practice so your attorney can review before we continue.'
  }
}

/** Process coaching only — never rewrite facts or invent better stories. */
export function buildProcessCoaching(opts: {
  answer: string
  mode: 'practice' | 'exam'
  thinAnswer: boolean
}): string | null {
  if (opts.mode !== 'practice') return null

  const tips: string[] = []
  const words = opts.answer.trim().split(/\s+/).filter(Boolean)

  if (/\bum+\b|\buh+\b|\blike\b|\byou know\b/i.test(opts.answer)) {
    tips.push('Try pausing briefly instead of filler words.')
  }
  if (words.length > 90) {
    tips.push('Answer the question asked, then stop. Shorter answers are easier for the officer to follow.')
  }
  if (opts.thinAnswer) {
    tips.push('If you do not remember, say “I don’t remember” instead of guessing.')
  }
  if (/^(yes|no)[.!]?$/i.test(opts.answer.trim())) {
    tips.push('A short yes/no is fine when that is the whole answer. Add a brief fact only if the officer asks.')
  }

  if (tips.length === 0) return null
  return tips.join(' ')
}

export function sanitizeClientVisibleFeedback(input: {
  pacingNotes?: string[]
  clarityNotes?: string[]
  fillerWordHints?: string[]
  questionsToReview?: string[]
  processReminders?: string[]
}) {
  const stripBanned = (s: string) =>
    !/\b(approv\w*|denial\w*|eligib\w*|inadmiss\w*|should say|legal advice|uscis will)\b/i.test(s)

  return {
    pacingNotes: (input.pacingNotes || []).filter(stripBanned),
    clarityNotes: (input.clarityNotes || []).filter(stripBanned),
    fillerWordHints: (input.fillerWordHints || []).filter(stripBanned),
    questionsToReview: (input.questionsToReview || []).filter(stripBanned),
    processReminders: (input.processReminders || []).filter(stripBanned),
  }
}
