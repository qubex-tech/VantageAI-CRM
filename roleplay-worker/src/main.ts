import {
  Agent,
  ServerOptions,
  cli,
  defineAgent,
  inference,
  voice,
  type JobContext,
} from '@livekit/agents'
import dotenv from 'dotenv'
import { fileURLToPath } from 'node:url'
import {
  buildCharacterBrief as buildTrialBrief,
  characterInstructions as trialInstructions,
} from '../../src/lib/roleplay/character-brief'
import { characterInstructions, type CharacterBrief } from '../../src/lib/roleplay/brief'
import {
  applyLearnerTurn,
  learnerAskedForAdvice,
  roundShouldEnd,
  sessionPastLimit,
  silenceAction,
  silencePrompt,
  type RoundState,
} from '../../src/lib/roleplay/round'
import {
  TRIAL_AGENT_NAME,
  isTrialEngine,
  isTrialLanguage,
  type TrialEngine,
  type TrialLanguage,
  type TrialMode,
} from '../../src/lib/roleplay/trial-scenario'
import { workerFetch } from './app-client'

dotenv.config({ path: '.env.local' })
dotenv.config({ path: '../.env.local' })
dotenv.config({ path: '../.env' })

type TrialMeta = {
  sessionId?: string
  language: TrialLanguage
  engine: TrialEngine
  mode: TrialMode
}

function readMeta(raw: string | undefined): TrialMeta {
  try {
    const parsed = JSON.parse(raw || '{}') as Record<string, unknown>
    return {
      sessionId: typeof parsed.sessionId === 'string' ? parsed.sessionId : undefined,
      language: isTrialLanguage(parsed.language) ? parsed.language : 'en',
      engine: isTrialEngine(parsed.engine) ? parsed.engine : 'pipeline',
      mode: parsed.mode === 'exam' ? 'exam' : 'practice',
    }
  } catch {
    return { language: 'en', engine: 'pipeline', mode: 'practice' }
  }
}

function createSession(language: TrialLanguage, engine: TrialEngine) {
  if (engine === 'realtime') {
    return new voice.AgentSession({
      llm: new inference.RealtimeModel({
        model: 'openai/gpt-realtime-2.1',
        voice: 'marin',
      }),
    })
  }

  return new voice.AgentSession({
    stt: new inference.STT({
      model: 'deepgram/nova-3',
      language,
    }),
    llm: new inference.LLM({ model: 'openai/gpt-4.1-mini' }),
    tts: new inference.TTS({
      model: 'fishaudio/s2.1-pro',
      voice: 'fa4c9eb3dccc4806b382b40d61c6b10a',
      language,
    }),
    turnHandling: {
      turnDetection: new inference.TurnDetector(),
    },
  })
}

function publishState(ctx: JobContext, state: string, question?: string) {
  const payload = new TextEncoder().encode(JSON.stringify({ type: 'state', state, question }))
  void ctx.room.localParticipant?.publishData(payload, { reliable: true, topic: 'roleplay' })
}

async function runSessionRound(ctx: JobContext, sessionId: string) {
  const brief = (await workerFetch('GET', `/api/internal/roleplay/sessions/${sessionId}/brief`)) as CharacterBrief
  const session = createSession(brief.language, 'pipeline')
  const startedAt = Date.now()
  let turnIndex = 0
  let paused = false
  let round: RoundState = {
    topicIndex: 0,
    followUpsUsed: 0,
    answeredTopicIds: [],
    startedAtMs: startedAt,
    minutes: brief.minutes,
    topics: brief.topics.map((topic) => ({
      id: topic.id,
      maxFollowUps: topic.maxFollowUps,
      required: topic.required,
    })),
  }

  const saveTurn = async (speaker: 'learner' | 'character', text: string, topicId: string | null) => {
    const index = turnIndex
    turnIndex += 1
    const endMs = Date.now() - startedAt
    await workerFetch('POST', `/api/internal/roleplay/sessions/${sessionId}/turns`, {
      index,
      speaker,
      text,
      startMs: Math.max(0, endMs - 1000),
      endMs,
      topicId,
      interrupted: false,
    })
  }

  const finish = async (reason: string) => {
    publishState(ctx, 'ended')
    await workerFetch('POST', `/api/internal/roleplay/sessions/${sessionId}/finish`, { endReason: reason })
  }

  session.on(voice.AgentSessionEventTypes.ConversationItemAdded, (event) => {
    const item = event.item
    if (!('role' in item) || !item.textContent) return
    const speaker = item.role === 'user' ? 'learner' : 'character'
    const topicId = brief.topics[round.topicIndex]?.id ?? null
    void saveTurn(speaker, item.textContent, topicId).catch(() => undefined)
    if (speaker !== 'learner' || paused) return
    if (learnerAskedForAdvice(item.textContent)) {
      session.generateReply({
        instructions:
          brief.language === 'es'
            ? 'Diga que no puede ayudar con eso aquí y continúe con la pregunta actual.'
            : 'Say you cannot help with that here, then continue with the current question.',
      })
      return
    }
    round = applyLearnerTurn(round, item.textContent)
    const ending = roundShouldEnd({ state: round, nowMs: Date.now() })
    if (ending.end) {
      session.generateReply({ instructions: `Say exactly: ${brief.closingLine}` })
      void finish(ending.reason || 'last_topic')
      return
    }
    const topic = brief.topics[round.topicIndex]
    if (!topic) return
    publishState(ctx, 'thinking', topic.prompt)
    session.generateReply({
      instructions: `Ask this, and you may rephrase it: ${topic.prompt}. Do not supply an answer.`,
    })
  })

  ctx.room.on('dataReceived', (payload: Uint8Array) => {
    try {
      const message = JSON.parse(new TextDecoder().decode(payload)) as { type?: string; text?: string }
      if (message.type === 'pause') {
        paused = true
        session.pauseReplyAuthorization()
        publishState(ctx, 'paused')
        return
      }
      if (message.type === 'resume') {
        paused = false
        session.resumeReplyAuthorization()
        publishState(ctx, 'listening')
        return
      }
      if (message.type === 'repeat' && !paused) {
        session.generateReply({
          instructions:
            brief.language === 'es'
              ? 'Repita la última pregunta.'
              : 'Repeat your last question.',
        })
      }
      if (message.type === 'forgot' && !paused) {
        const text = brief.language === 'es' ? 'No recuerdo.' : "I don't remember."
        void saveTurn('learner', text, brief.topics[round.topicIndex]?.id ?? null)
        round = applyLearnerTurn(round, text)
      }
      if (message.type === 'typed' && message.text && !paused) {
        void saveTurn('learner', message.text, brief.topics[round.topicIndex]?.id ?? null)
        round = applyLearnerTurn(round, message.text)
        session.generateReply({
          instructions: `The learner typed: ${message.text}. Continue the round. Do not end it because of the content.`,
        })
      }
    } catch {
      // Ignore malformed controls.
    }
  })

  await session.start({
    agent: Agent.create({ instructions: characterInstructions(brief) }),
    room: ctx.room,
    record: false,
  })
  await ctx.connect()
  const first = brief.topics[0]
  publishState(ctx, 'speaking', first?.prompt)
  session.generateReply({
    instructions: `Say exactly: ${brief.openingLine} Then ask: ${first?.prompt ?? brief.openingLine}`,
  })

  let lastSpeechAt = Date.now()
  let silencePromptedAt: number | null = null
  const noteSpeech = () => {
    lastSpeechAt = Date.now()
    silencePromptedAt = null
  }
  session.on(voice.AgentSessionEventTypes.UserStateChanged, (event) => {
    if (event.newState === 'speaking') noteSpeech()
  })
  session.on(voice.AgentSessionEventTypes.AgentStateChanged, (event) => {
    if (event.newState === 'speaking') noteSpeech()
  })

  const timer = setInterval(() => {
    const now = Date.now()
    if (sessionPastLimit(startedAt, brief.minutes, now)) {
      clearInterval(timer)
      void finish('time_limit')
      return
    }
    const ending = roundShouldEnd({ state: round, nowMs: now })
    if (ending.end) {
      clearInterval(timer)
      void finish(ending.reason || 'time_limit')
      return
    }
    const silence = silenceAction({ lastSpeechAtMs: lastSpeechAt, nowMs: now, promptedAtMs: silencePromptedAt })
    if (silence === 'prompt') {
      silencePromptedAt = now
      const prompt = silencePrompt(brief.language)
      publishState(ctx, 'listening', prompt)
      session.generateReply({ instructions: `Say exactly: ${prompt}` })
      return
    }
    if (silence === 'end') {
      clearInterval(timer)
      void finish('silence')
    }
  }, 1000)
}

export default defineAgent({
  entry: async (ctx: JobContext) => {
    const meta = readMeta(ctx.job.metadata)
    if (meta.sessionId) {
      await runSessionRound(ctx, meta.sessionId)
      return
    }

    const brief = buildTrialBrief({ language: meta.language, mode: meta.mode })
    const session = createSession(meta.language, meta.engine)
    let paused = false

    ctx.room.on('dataReceived', (payload: Uint8Array) => {
      try {
        const message = JSON.parse(new TextDecoder().decode(payload)) as { type?: string }
        if (message.type === 'pause') {
          paused = true
          session.pauseReplyAuthorization()
          return
        }
        if (message.type === 'resume') {
          paused = false
          session.resumeReplyAuthorization()
          return
        }
        if (message.type === 'repeat' && !paused) {
          session.generateReply({
            instructions:
              meta.language === 'es'
                ? 'Repita la última pregunta, con las mismas palabras si puede.'
                : 'Repeat your last question, in the same words if you can.',
          })
        }
      } catch {
        // Ignore malformed trial controls.
      }
    })

    await session.start({
      agent: Agent.create({ instructions: trialInstructions(brief) }),
      room: ctx.room,
      record: false,
    })
    await ctx.connect()
    session.generateReply({
      instructions:
        meta.language === 'es'
          ? `Diga exactamente: ${brief.openingLine} Luego haga la primera pregunta.`
          : `Say exactly: ${brief.openingLine} Then ask the first question.`,
    })
  },
})

cli.runApp(
  new ServerOptions({
    agent: fileURLToPath(import.meta.url),
    agentName: process.env.LIVEKIT_AGENT_NAME?.trim() || TRIAL_AGENT_NAME,
  })
)
