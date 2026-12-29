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
  buildCharacterBrief,
  characterInstructions,
} from '../../src/lib/roleplay/character-brief'
import {
  TRIAL_AGENT_NAME,
  isTrialEngine,
  isTrialLanguage,
  type TrialEngine,
  type TrialLanguage,
  type TrialMode,
} from '../../src/lib/roleplay/trial-scenario'

dotenv.config({ path: '.env.local' })
dotenv.config({ path: '../.env.local' })
dotenv.config({ path: '../.env' })

type TrialMeta = {
  language: TrialLanguage
  engine: TrialEngine
  mode: TrialMode
}

function readMeta(raw: string | undefined): TrialMeta {
  try {
    const parsed = JSON.parse(raw || '{}') as Record<string, unknown>
    return {
      language: isTrialLanguage(parsed.language) ? parsed.language : 'en',
      engine: isTrialEngine(parsed.engine) ? parsed.engine : 'pipeline',
      mode: parsed.mode === 'exam' ? 'exam' : 'practice',
    }
  } catch {
    return { language: 'en', engine: 'pipeline', mode: 'practice' }
  }
}

function createSession(meta: TrialMeta) {
  if (meta.engine === 'realtime') {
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
      language: meta.language,
    }),
    llm: new inference.LLM({ model: 'openai/gpt-4.1-mini' }),
    tts: new inference.TTS({
      model: 'fishaudio/s2.1-pro',
      voice: 'fa4c9eb3dccc4806b382b40d61c6b10a',
      language: meta.language,
    }),
    turnHandling: {
      turnDetection: new inference.TurnDetector(),
    },
  })
}

export default defineAgent({
  entry: async (ctx: JobContext) => {
    const meta = readMeta(ctx.job.metadata)
    const brief = buildCharacterBrief({ language: meta.language, mode: meta.mode })
    const session = createSession(meta)
    let userSpeechEndedAt: number | null = null
    let paused = false

    session.on(voice.AgentSessionEventTypes.UserStateChanged, (event) => {
      if (event.newState === 'listening' && event.oldState === 'speaking') {
        userSpeechEndedAt = event.speechTimestamp ?? event.createdAt
      }
    })

    session.on(voice.AgentSessionEventTypes.AgentStateChanged, (event) => {
      if (event.newState !== 'speaking' || userSpeechEndedAt == null) return
      const replyMs = Math.max(0, event.createdAt - userSpeechEndedAt)
      userSpeechEndedAt = null
      const payload = new TextEncoder().encode(JSON.stringify({ type: 'reply', replyMs }))
      void ctx.room.localParticipant?.publishData(payload, {
        reliable: true,
        topic: 'roleplay-trial',
      })
      console.info('[roleplay.trial]', {
        event: 'reply',
        engine: meta.engine,
        language: meta.language,
        replyMs,
      })
    })

    session.on(voice.AgentSessionEventTypes.MetricsCollected, (event) => {
      const metric = event.metrics
      if (metric.type === 'llm_metrics') {
        console.info('[roleplay.trial]', {
          event: 'llm',
          durationMs: metric.durationMs,
          ttftMs: metric.ttftMs,
        })
      } else if (metric.type === 'tts_metrics') {
        console.info('[roleplay.trial]', {
          event: 'tts',
          durationMs: metric.durationMs,
          ttfbMs: metric.ttfbMs,
        })
      } else if (metric.type === 'stt_metrics') {
        console.info('[roleplay.trial]', {
          event: 'stt',
          durationMs: metric.durationMs,
        })
      }
    })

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
      agent: Agent.create({ instructions: characterInstructions(brief) }),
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
