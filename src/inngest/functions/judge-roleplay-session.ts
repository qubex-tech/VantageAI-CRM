import { inngest } from '@/inngest/client'
import { runRoleplayJudge } from '@/lib/roleplay/session'

export const judgeRoleplaySession = inngest.createFunction(
  {
    id: 'judge-roleplay-session',
    name: 'Judge roleplay session',
    retries: 2,
    concurrency: { limit: 4, key: 'event.data.practiceId' },
  },
  { event: 'roleplay/session.finished' },
  async ({ event, step }) => {
    const { sessionId, practiceId } = event.data as { sessionId: string; practiceId: string }
    return step.run('judge', async () => runRoleplayJudge(sessionId, practiceId))
  }
)
