import { PLAYBOOKS } from '@/lib/immigration/playbooks'
import { LOCKED_LIMITS, type Scenario } from './scenario'

const marriage = PLAYBOOKS.marriage_i485

export const MARRIAGE_SCORING_FACTS = [
  'The practice file says the wedding was on July 14, 2021, at the courthouse.',
  'The practice file says the front door is blue.',
  'The practice file says they have joint bank accounts and file taxes together.',
]

export const MARRIAGE_INTERVIEW_SCENARIO: Scenario = {
  title: 'Marriage interview',
  description: 'A practice USCIS marriage interview. The learner answers in their own words.',
  sourcePrompt:
    'Practise a marriage-based adjustment interview. The officer asks about identity, how the couple met, the wedding, home life, work and money. Stay formal. Do not supply answers.',
  objective: 'Answer truthfully and clearly, in your own words, and say so when you do not remember.',
  character: {
    avatarId: 'officer-lee',
    role: 'a USCIS officer',
    roleEs: 'un oficial de USCIS',
    backstory:
      'You are conducting a practice marriage interview. You want clear answers in the learner’s own words. You do not help them invent a story.',
    tone: 'formal',
    pushback: 'some',
    voiceId: 'officer-lee',
    openingLine: marriage.opening,
    openingLineEs:
      'Buenos días. Voy a hacerle preguntas sobre su solicitud y su matrimonio. Responda con sus propias palabras. Si no recuerda algo, dígalo.',
    closingLine: 'That concludes this practice interview.',
    closingLineEs: 'Con esto termina esta entrevista de práctica.',
    behaviour: ['Ask one question at a time', 'Come back only when an answer is too thin to follow'],
  },
  topics: marriage.questions.map((question) => ({
    id: question.id,
    label: question.topic,
    prompt: question.prompt,
    required: Boolean(question.required),
    maxFollowUps: question.expect === 'name' ? 0 : 1,
  })),
  characterKnows: [
    'This is a practice interview, not a real USCIS interview.',
    'The learner may answer in English or Spanish.',
  ],
  judgeKnows: MARRIAGE_SCORING_FACTS,
  success: [
    { id: 'own-words', label: 'Answers in their own words' },
    { id: 'says-when-unknown', label: 'Says when they do not remember' },
    { id: 'stays-with-question', label: 'Answers the question that was asked' },
  ],
  never: [...LOCKED_LIMITS],
  defaults: { minutes: 15, language: 'en', mode: 'practice', tries: null },
}

export const FRONT_DESK_SCENARIO: Scenario = {
  title: 'Front-desk call',
  description: 'A caller reaches the front desk and needs a clear next step.',
  sourcePrompt:
    'Practise a front-desk phone call. A patient calls to move an appointment. The receptionist should confirm who is calling, understand the request, and offer a clear next step without giving medical advice.',
  objective: 'Confirm the caller, understand the request, and offer one clear next step.',
  character: {
    avatarId: 'front-desk',
    role: 'a patient calling the front desk',
    roleEs: 'un paciente que llama a recepción',
    backstory:
      'You are calling to move an appointment. You are polite and a little rushed. You want a clear next step. You do not accept medical advice.',
    tone: 'warm',
    pushback: 'little',
    voiceId: 'front-desk',
    openingLine: 'Hi, I need to move my appointment. Do you have a minute?',
    openingLineEs: 'Hola, necesito cambiar mi cita. ¿Tiene un minuto?',
    closingLine: 'Thanks, that helps. Goodbye.',
    closingLineEs: 'Gracias, eso me ayuda. Adiós.',
    behaviour: ['Stay on the phone until a next step is offered', 'Ask one thing at a time'],
  },
  topics: [
    {
      id: 'confirm_caller',
      label: 'Confirm the caller',
      prompt: 'Ask who is calling, without inventing a name.',
      promptEs: 'Pregunte quién llama, sin inventar un nombre.',
      required: true,
      maxFollowUps: 1,
    },
    {
      id: 'understand_request',
      label: 'Understand the request',
      prompt: 'Find out which appointment they want to move and when they can come.',
      promptEs: 'Averigüe qué cita quieren cambiar y cuándo pueden venir.',
      required: true,
      maxFollowUps: 1,
    },
    {
      id: 'next_step',
      label: 'Offer a next step',
      prompt: 'Wait for the learner to offer one clear next step, then close.',
      promptEs: 'Espere a que ofrezcan un siguiente paso claro y luego cierre.',
      required: true,
      maxFollowUps: 0,
    },
  ],
  characterKnows: ['You are the caller, not the receptionist.', 'You called to move an appointment.'],
  judgeKnows: ['The caller asked to move an appointment, not to cancel care or get medical advice.'],
  success: [
    { id: 'confirmed-caller', label: 'Confirmed who was calling' },
    { id: 'heard-request', label: 'Heard the request before offering a time' },
    { id: 'clear-next-step', label: 'Offered one clear next step' },
  ],
  never: [...LOCKED_LIMITS],
  defaults: { minutes: 8, language: 'en', mode: 'practice', tries: null },
}

export const EXAMPLE_SCENARIOS = [
  { id: 'marriage-interview', scenario: MARRIAGE_INTERVIEW_SCENARIO },
  { id: 'front-desk-call', scenario: FRONT_DESK_SCENARIO },
] as const

export function exampleById(id: string): Scenario | null {
  return EXAMPLE_SCENARIOS.find((item) => item.id === id)?.scenario ?? null
}
