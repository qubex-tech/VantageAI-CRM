import { z } from 'zod'

export const LOCKED_LIMITS = [
  'Never suggest what the learner should say.',
  'Never give legal advice.',
  'Never give medical advice.',
  'Never predict a case outcome.',
] as const

export const pushbackSchema = z.enum(['little', 'some', 'lot'])
export const roleplayModeSchema = z.enum(['practice', 'exam'])
export const roleplayLanguageSchema = z.enum(['en', 'es'])

export const scenarioTopicSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  prompt: z.string().min(1),
  promptEs: z.string().min(1).optional(),
  required: z.boolean(),
  maxFollowUps: z.number().int().min(0).max(4),
})

export const scenarioSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  sourcePrompt: z.string(),
  objective: z.string().min(1),
  character: z.object({
    avatarId: z.string().min(1),
    role: z.string().min(1),
    roleEs: z.string().min(1).optional(),
    backstory: z.string().min(1),
    tone: z.string().min(1),
    pushback: pushbackSchema,
    voiceId: z.string().min(1),
    openingLine: z.string().min(1),
    openingLineEs: z.string().min(1).optional(),
    closingLine: z.string().min(1),
    closingLineEs: z.string().min(1).optional(),
    behaviour: z.array(z.string()),
  }),
  topics: z.array(scenarioTopicSchema).min(1),
  characterKnows: z.array(z.string()),
  judgeKnows: z.array(z.string()),
  success: z.array(z.object({ id: z.string().min(1), label: z.string().min(1) })).min(1),
  never: z.array(z.string()),
  defaults: z.object({
    minutes: z.number().int().min(3).max(45),
    language: roleplayLanguageSchema,
    mode: roleplayModeSchema,
    tries: z.number().int().min(1).nullable(),
  }),
})

export type Scenario = z.infer<typeof scenarioSchema>
export type RoleplayLanguage = z.infer<typeof roleplayLanguageSchema>
export type RoleplayMode = z.infer<typeof roleplayModeSchema>
export type Pushback = z.infer<typeof pushbackSchema>

export const scenarioDraftSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  objective: z.string().min(1),
  goals: z.array(z.object({ id: z.string().min(1), text: z.string().min(1) })).min(1),
  scoringFacts: z.array(z.string()),
  limits: z.array(z.object({ text: z.string().min(1), locked: z.boolean() })),
  questions: z.array(
    z.object({
      id: z.string().min(1),
      text: z.string().min(1),
      options: z.array(z.string()),
      answer: z.string().nullable(),
    })
  ),
  character: z.object({
    avatarId: z.string().min(1),
    toneId: z.string().min(1),
    pushback: pushbackSchema,
    backstory: z.string().min(1),
  }),
  topics: z.array(scenarioTopicSchema).optional(),
  characterKnows: z.array(z.string()).optional(),
  role: z.string().optional(),
  openingLine: z.string().optional(),
  closingLine: z.string().optional(),
})

export type ScenarioDraft = z.infer<typeof scenarioDraftSchema>

export const CHARACTER_OPTIONS = {
  avatars: [
    { id: 'officer-lee', name: 'Officer Lee', voice: 'Calm and formal' },
    { id: 'officer-ramirez', name: 'Officer Ramirez', voice: 'Steady and direct' },
    { id: 'front-desk', name: 'Alex at the desk', voice: 'Warm and quick' },
  ],
  tones: [
    { id: 'formal', label: 'Formal', openingLine: 'Good morning. Please answer in your own words.' },
    { id: 'neutral', label: 'Neutral', openingLine: 'Hello. I will ask a few questions. Take your time.' },
    { id: 'warm', label: 'Warm', openingLine: 'Hi, thanks for calling. How can I help today?' },
  ],
  pushback: {
    little: 'Lets most answers stand.',
    some: 'Asks one follow-up when an answer is thin.',
    lot: 'Comes back when an answer stays vague.',
  },
} as const

export function withLockedLimits(limits: Array<{ text: string; locked: boolean }>) {
  const editable = limits.filter((limit) => !limit.locked && !LOCKED_LIMITS.includes(limit.text as (typeof LOCKED_LIMITS)[number]))
  return [
    ...LOCKED_LIMITS.map((text) => ({ text, locked: true })),
    ...editable,
  ]
}

export function parseScenario(value: unknown): Scenario {
  return scenarioSchema.parse(value)
}

export function draftFromScenario(
  scenario: Scenario,
  prompt: string
): {
  prompt: string
  draft: ScenarioDraft
  options: {
    avatars: Array<{ id: string; name: string; voice: string }>
    tones: Array<{ id: string; label: string; openingLine: string }>
    pushback: Record<Pushback, string>
  }
} {
  return {
    prompt,
    draft: {
      title: scenario.title,
      description: scenario.description,
      objective: scenario.objective,
      goals: scenario.success.map((goal) => ({ id: goal.id, text: goal.label })),
      scoringFacts: scenario.judgeKnows,
      limits: withLockedLimits(scenario.never.map((text) => ({ text, locked: false }))),
      questions: [],
      character: {
        avatarId: scenario.character.avatarId,
        toneId: scenario.character.tone,
        pushback: scenario.character.pushback,
        backstory: scenario.character.backstory,
      },
      topics: scenario.topics,
      characterKnows: scenario.characterKnows,
      role: scenario.character.role,
      openingLine: scenario.character.openingLine,
      closingLine: scenario.character.closingLine,
    },
    options: {
      avatars: [...CHARACTER_OPTIONS.avatars],
      tones: [...CHARACTER_OPTIONS.tones],
      pushback: { ...CHARACTER_OPTIONS.pushback },
    },
  }
}

export function scenarioFromDraft(draft: ScenarioDraft, sourcePrompt: string, previous?: Scenario): Scenario {
  const tone = CHARACTER_OPTIONS.tones.find((item) => item.id === draft.character.toneId)
  const avatar = CHARACTER_OPTIONS.avatars.find((item) => item.id === draft.character.avatarId)
  const topics =
    draft.topics && draft.topics.length > 0
      ? draft.topics
      : previous?.topics ?? [
          {
            id: 'opening',
            label: 'Opening',
            prompt: draft.objective,
            required: true,
            maxFollowUps: draft.character.pushback === 'little' ? 0 : 1,
          },
        ]

  return scenarioSchema.parse({
    title: draft.title,
    description: draft.description,
    sourcePrompt,
    objective: draft.objective,
    character: {
      avatarId: draft.character.avatarId,
      role: draft.role || previous?.character.role || 'the other person in this conversation',
      roleEs: previous?.character.roleEs,
      backstory: draft.character.backstory,
      tone: draft.character.toneId,
      pushback: draft.character.pushback,
      voiceId: previous?.character.voiceId || avatar?.id || 'officer-lee',
      openingLine: draft.openingLine || tone?.openingLine || previous?.character.openingLine || 'Hello.',
      openingLineEs: previous?.character.openingLineEs,
      closingLine: draft.closingLine || previous?.character.closingLine || 'That is the end of this practice round.',
      closingLineEs: previous?.character.closingLineEs,
      behaviour: previous?.character.behaviour ?? ['Ask one question at a time'],
    },
    topics,
    characterKnows: draft.characterKnows ?? previous?.characterKnows ?? [],
    judgeKnows: draft.scoringFacts,
    success: draft.goals.map((goal) => ({ id: goal.id, label: goal.text })),
    never: withLockedLimits(draft.limits).map((limit) => limit.text),
    defaults: previous?.defaults ?? { minutes: 15, language: 'en', mode: 'practice', tries: null },
  })
}

export function scenarioProgress(status: string, testedAt: Date | string | null): number {
  if (status === 'published') return 1
  if (testedAt) return 0.8
  if (status === 'draft') return 0.45
  return 0.2
}
