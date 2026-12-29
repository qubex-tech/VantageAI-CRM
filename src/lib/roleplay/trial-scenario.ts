/**
 * Hard-coded immigration scenario for the staff voice trial.
 * Character-visible fields only. Scoring facts live in judge-facts.ts.
 */

export const TRIAL_SCENARIO_ID = 'marriage_trial'
export const TRIAL_AGENT_NAME = 'vantage-roleplay-trial'

export type TrialLanguage = 'en' | 'es'
export type TrialEngine = 'pipeline' | 'realtime'
export type TrialMode = 'practice' | 'exam'

export type TrialTopic = {
  id: string
  prompt: { en: string; es: string }
}

export const TRIAL_TOPICS: TrialTopic[] = [
  {
    id: 'identity_name',
    prompt: {
      en: 'Please state your full legal name.',
      es: 'Por favor, diga su nombre legal completo.',
    },
  },
  {
    id: 'how_met',
    prompt: {
      en: 'How did you and your spouse first meet?',
      es: '¿Cómo se conocieron usted y su cónyuge?',
    },
  },
  {
    id: 'wedding',
    prompt: {
      en: 'When and where did you get married?',
      es: '¿Cuándo y dónde se casaron?',
    },
  },
  {
    id: 'home',
    prompt: {
      en: 'Where do you live together now?',
      es: '¿Dónde viven juntos ahora?',
    },
  },
  {
    id: 'finances',
    prompt: {
      en: 'Do you have joint bank accounts, and do you file taxes together?',
      es: '¿Tienen cuentas bancarias conjuntas y declaran impuestos juntos?',
    },
  },
]

export const TRIAL_OPENING = {
  en: 'Good morning. This is a practice interview. Please answer in your own words. If you do not remember something, say so.',
  es: 'Buenos días. Esta es una entrevista de práctica. Responda con sus propias palabras. Si no recuerda algo, dígalo.',
}

export const TRIAL_CLOSING = {
  en: 'That is the end of this practice round.',
  es: 'Este es el final de esta ronda de práctica.',
}

export function isTrialLanguage(value: unknown): value is TrialLanguage {
  return value === 'en' || value === 'es'
}

export function isTrialEngine(value: unknown): value is TrialEngine {
  return value === 'pipeline' || value === 'realtime'
}
