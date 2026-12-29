'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ScenarioBuilder, ScenarioList, type AssignmentInput, type DraftResult, type ScenarioDraft, type ScenarioSummary, type Trial } from './RoleplayPractice'

const EXAMPLES = [
  {
    id: 'marriage-interview',
    name: 'Marriage interview',
    prompt:
      'Practise a marriage-based adjustment interview. The officer asks about identity, how the couple met, the wedding, home life, work and money.',
  },
  {
    id: 'front-desk-call',
    name: 'Front-desk call',
    prompt:
      'Practise a front-desk phone call. A patient calls to move an appointment. Confirm who is calling, understand the request, and offer a clear next step.',
  },
]

export function RoleplayStaffApp({ scenarioId }: { scenarioId?: string }) {
  const router = useRouter()
  const [scenarios, setScenarios] = useState<ScenarioSummary[]>([])
  const [assignees, setAssignees] = useState<Array<{ id: string; name: string; detail: string }>>([])
  const [initial, setInitial] = useState<(DraftResult & { prompt: string }) | undefined>()
  const [activeId, setActiveId] = useState<string | null>(scenarioId ?? null)
  const [line, setLine] = useState('Open the room and say the opening line.')
  const [saveLabel, setSaveLabel] = useState('')
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [scenarioRes, peopleRes] = await Promise.all([fetch('/api/roleplay/scenarios'), fetch('/api/roleplay/assignments')])
    const scenarioData = await scenarioRes.json()
    const peopleData = await peopleRes.json()
    if (!scenarioRes.ok) throw new Error(scenarioData.error || 'Could not load scenarios')
    setScenarios(scenarioData.scenarios || [])
    if (peopleRes.ok) setAssignees(peopleData.assignees || [])
  }, [])

  useEffect(() => {
    void load().catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load scenarios'))
  }, [load])

  useEffect(() => {
    if (!scenarioId) return
    void fetch(`/api/roleplay/scenarios/${scenarioId}`)
      .then(async (res) => {
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Could not open the scenario')
        if (data.draft) setInitial({ prompt: data.prompt, draft: data.draft, options: data.options })
        setActiveId(scenarioId)
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not open the scenario'))
  }, [scenarioId])

  const trial: Trial = useMemo(
    () => ({
      line,
      next: () => setLine('Ask the next question from the scenario, one at a time.'),
      change: async (instruction) => {
        setLine(`Noted: ${instruction}`)
        return 'The draft will use that change on the next try.'
      },
    }),
    [line]
  )

  if (!activeId && !scenarioId) {
    return (
      <div>
        {error ? <p className="px-6 pt-4 text-[#9A3412]">{error}</p> : null}
        <ScenarioList
          scenarios={scenarios}
          onOpen={(id) => router.push(`/roleplay/${id}`)}
          onNew={() => {
            void fetch('/api/roleplay/scenarios', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ exampleId: 'marriage-interview' }),
            })
              .then(async (res) => {
                const data = await res.json()
                if (!res.ok) throw new Error(data.error || 'Could not start a scenario')
                router.push(`/roleplay/${data.id}`)
              })
              .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not start a scenario'))
          }}
          onExamples={() => {
            void fetch('/api/roleplay/scenarios', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ exampleId: 'front-desk-call' }),
            })
              .then(async (res) => {
                const data = await res.json()
                if (!res.ok) throw new Error(data.error || 'Could not copy the example')
                router.push(`/roleplay/${data.id}`)
              })
              .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not copy the example'))
          }}
        />
      </div>
    )
  }

  return (
    <ScenarioBuilder
      examples={EXAMPLES}
      initial={initial}
      assignees={assignees}
      results={[
        { who: 'The person practising', what: 'Coaching on delivery only.' },
        { who: 'Scoring', what: 'Facts only the scoring sees. The live character never receives them.' },
      ]}
      trial={trial}
      saveLabel={saveLabel}
      onDraft={async (prompt, document) => {
        const documentText = document && document.type.startsWith('text/') ? await document.text() : null
        const res = await fetch('/api/roleplay/scenarios/draft', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, documentText }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Could not draft the scenario')
        return data as DraftResult
      }}
      onChange={(draft: ScenarioDraft) => {
        if (!activeId) return
        setSaveLabel('Saving…')
        void fetch(`/api/roleplay/scenarios/${activeId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ draft, prompt: initial?.prompt || '' }),
        }).then((res) => setSaveLabel(res.ok ? 'Draft saved' : 'Could not save'))
      }}
      onTrialOpen={() => {
        if (!activeId) return
        setLine('Starting a test round. Only you can hear this.')
        void fetch(`/api/roleplay/scenarios/${activeId}/trial`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ start: false }),
        }).then(async (res) => {
          const data = await res.json()
          if (res.ok && data.sessionId) {
            setLine('Test round saved.')
            router.push(`/roleplay/preview/${data.sessionId}`)
            return
          }
          else setLine(data.error || 'Could not save the test round')
        })
      }}
      onAssign={async (_draft: ScenarioDraft, assignment: AssignmentInput) => {
        if (!activeId) throw new Error('Save the scenario first')
        const res = await fetch('/api/roleplay/assignments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scenarioId: activeId, ...assignment }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Could not assign this round')
      }}
      onExit={() => router.push('/roleplay')}
    />
  )
}
