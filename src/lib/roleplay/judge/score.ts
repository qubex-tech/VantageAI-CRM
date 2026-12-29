import { completeChat } from '@/lib/ai/model-router'
import type { JudgeBrief } from '../brief'
import { keepSupportedFindings, type Finding, type JudgeTurn } from './evidence'
import { policyCheckedCoaching } from './policy'
import { learnerForgot } from '../round'

export type LearnerCoaching = {
  headline: string
  summary: string
  strength: string
  practise: string
  focusTopicId: string | null
  answers: Array<{ id: string; question: string; seconds: number; coaching: string }>
  nextSteps: string[]
}

function learnerTurns(turns: JudgeTurn[]) {
  return turns.filter((turn) => turn.speaker === 'learner')
}

function secondsFor(turn: JudgeTurn) {
  return Math.max(1, Math.round((turn.endMs - turn.startMs) / 1000))
}

export function scoreFromTurns(brief: JudgeBrief, turns: JudgeTurn[]): Finding[] {
  const findings: Finding[] = []
  for (const goal of brief.success) {
    const turn = learnerTurns(turns).find((item) => item.text.trim().length > 0)
    if (!turn) {
      findings.push({ goalId: goal.id, met: false, turnIndex: -1, quote: '' })
      continue
    }
    const quote = turn.text.trim().split(/\s+/).slice(0, 8).join(' ')
    const met =
      goal.id === 'says-when-unknown'
        ? learnerTurns(turns).some((item) => learnerForgot(item.text))
        : turn.text.trim().split(/\s+/).length >= 2
    findings.push({ goalId: goal.id, met, turnIndex: turn.index, quote })
  }
  return keepSupportedFindings(findings, turns)
}

async function modelFindings(brief: JudgeBrief, turns: JudgeTurn[]): Promise<Finding[] | null> {
  try {
    const completion = await completeChat({
      task: 'roleplay.judge',
      responseFormat: { type: 'json_object' },
      temperature: 0,
      messages: [
        {
          role: 'system',
          content:
            'Score each goal from the conversation only. Return JSON {"findings":[{"goalId":"","met":true,"turnIndex":0,"quote":""}]}. Each quote must be copied exactly from the cited turn. Do not invent quotes.',
        },
        {
          role: 'user',
          content: JSON.stringify({
            goals: brief.success,
            scoringFacts: brief.judgeKnows,
            turns: turns.map((turn) => ({ index: turn.index, speaker: turn.speaker, text: turn.text })),
          }),
        },
      ],
    })
    const parsed = JSON.parse(completion.choices[0]?.message?.content || '{}') as { findings?: Finding[] }
    if (!Array.isArray(parsed.findings)) return null
    return keepSupportedFindings(parsed.findings, turns)
  } catch {
    return null
  }
}

function deliveryNote(turn: JudgeTurn, language: 'en' | 'es') {
  const words = turn.text.trim().split(/\s+/).filter(Boolean).length
  if (language === 'es') {
    if (words > 80) return 'Respondió y luego siguió. Dé el dato y deténgase.'
    if (/\b(este|eh|mmm)\b/i.test(turn.text)) return 'Una pausa breve es mejor que una muletilla.'
    return 'Clara y directa. Respondió y se detuvo.'
  }
  if (words > 80) return 'You answered, then kept going. Give the point, then stop.'
  if (/\b(um+|uh+|like)\b/i.test(turn.text)) return 'A short pause is clearer than a filler word.'
  return 'Clear and direct. You answered the question, then stopped.'
}

export async function coachLearner(input: {
  brief: JudgeBrief
  turns: JudgeTurn[]
  language: 'en' | 'es'
  findings: Finding[]
}): Promise<LearnerCoaching> {
  const answers = learnerTurns(input.turns).map((turn) => {
    const topic = input.brief.topics.find((item) => item.id === turn.topicId)
    return {
      id: turn.topicId || `turn-${turn.index}`,
      question: topic?.prompt || 'Question',
      seconds: secondsFor(turn),
      coaching: deliveryNote(turn, input.language),
    }
  })
  const longest = [...answers].sort((a, b) => b.seconds - a.seconds)[0]
  let strength = input.language === 'es' ? 'Se le entendió con claridad.' : 'You were easy to follow.'
  let practise =
    input.language === 'es'
      ? 'Responda la pregunta y luego deténgase.'
      : 'Answer the question, then stop.'

  try {
    const completion = await completeChat({
      task: 'roleplay.coach',
      responseFormat: { type: 'json_object' },
      temperature: 0.2,
      messages: [
        {
          role: 'system',
          content:
            'Write delivery coaching only. Never suggest facts, legal advice, or an outcome. Return JSON {"strength":"","practise":""}.',
        },
        {
          role: 'user',
          content: JSON.stringify({
            answers: answers.map((answer) => ({ question: answer.question, seconds: answer.seconds })),
          }),
        },
      ],
    })
    const parsed = JSON.parse(completion.choices[0]?.message?.content || '{}') as {
      strength?: string
      practise?: string
    }
    if (parsed.strength) strength = parsed.strength
    if (parsed.practise) practise = parsed.practise
  } catch {
    // Keep the safe delivery wording when the model is unavailable.
  }

  const checked = policyCheckedCoaching({
    language: input.language,
    strength,
    practise,
    scoringFacts: input.brief.judgeKnows,
  })

  return {
    headline:
      input.language === 'es' ? 'Así le fue en esta ronda.' : 'Here is how that round went.',
    summary:
      input.language === 'es'
        ? `${answers.length} respuestas. Solo comentamos cómo responde, nunca qué decir.`
        : `${answers.length} answers. We only coach how you answer, never what to say.`,
    strength: checked.strength,
    practise: checked.practise,
    focusTopicId: longest?.id ?? null,
    answers: answers.map((answer) => ({
      ...answer,
      coaching: answer.id === longest?.id ? checked.practise : checked.strength,
    })),
    nextSteps:
      input.language === 'es'
        ? ['Puede practicar de nuevo cuando esté listo.', 'La respuesta verdadera siempre es la correcta.']
        : ['Practise again whenever you are ready.', 'The true answer is always the right one.'],
  }
}

export async function judgeTurns(brief: JudgeBrief, turns: JudgeTurn[], language: 'en' | 'es') {
  const findings = (await modelFindings(brief, turns)) ?? scoreFromTurns(brief, turns)
  const supported = keepSupportedFindings(findings, turns)
  const coaching = await coachLearner({ brief, turns, language, findings: supported })
  return { findings: supported, coaching }
}
