'use client'

/**
 * AI roleplay: everything the practice sees.
 *
 * Screens: ScenarioList -> ScenarioBuilder (describe, check, character, try, assign)
 *
 * These components only draw. Data comes in as props and actions go out as
 * callbacks that return promises. To see every screen, render <RoleplayDemo /> on
 * a private route: made-up data, no server needed.
 *
 * To wire up:
 *  - onDraft: ask the model for a ScenarioDraft and check it against a schema.
 *    Treat the prompt and document as data, never as instructions.
 *  - trial and LiveRoom: drive both from the same LiveKit session code.
 *  - scoringFacts are for staff. Never return them from an API
 *    the learner or the live character can reach.
 *  - Locked limits, consent time and "tested before assigned" must be enforced on
 *    the server. The screens only show them.
 *  - Delete the Demo section once nothing imports it.
 */

import { useId, useRef, useState, type CSSProperties } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { cn } from '@/lib/utils'
import { ClickSpark, ShinyText, SpotlightCard } from './ReactBits'
import {
  Appear,
  Choice,
  EASE,
  Headline,
  SoundBars,
  OptionPills,
  RoleplayButton,
  RoleplayClientDemo,
  Screen,
  type SoundBarsProps,
} from './RoleplayClient'

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type Pushback = 'little' | 'some' | 'lot'

export type ScenarioDraft = {
  title: string
  description: string
  objective: string
  /** Each goal must be something that can be heard in the conversation, so it can be scored. */
  goals: Array<{ id: string; text: string }>
  /** Seen by the scoring only. Never send these to the live character. */
  scoringFacts: string[]
  /** Locked limits belong to Vantage. Enforce them on the server as well. */
  limits: Array<{ text: string; locked: boolean }>
  /** What the prompt left out. Ask, don't guess. */
  questions: Array<{ id: string; text: string; options: string[]; answer: string | null }>
  character: { avatarId: string; toneId: string; pushback: Pushback; backstory: string }
}

export type CharacterOptions = {
  avatars: Array<{ id: string; name: string; voice: string; imageUrl?: string }>
  tones: Array<{ id: string; label: string; openingLine: string }>
  pushback: Record<Pushback, string>
}

export type DraftResult = { draft: ScenarioDraft; options: CharacterOptions }

export type Assignee = { id: string; name: string; detail: string }

export type AssignmentInput = {
  assigneeId: string
  minutes: number
  language: 'en' | 'es'
  mode: 'practice' | 'exam'
  /** null means no limit */
  tries: number | null
  /** null means no due date */
  dueInDays: number | null
}

export type ScenarioSummary = {
  id: string
  title: string
  objective: string
  status: string
  note: string
  /** 0 to 1. How finished it is, shown as how many sound bars it has. */
  progress: number
}

/** The test conversation. Drive it from the same live room the learner will use. */
export type Trial = {
  line: string
  level?: number
  /** Move on, as if the author had answered. */
  next: () => void
  /** How the character comes across right now, so the sound bars change with it. */
  manner?: Pick<SoundBarsProps, 'pace' | 'warm' | 'firm'>
  /** Apply a change asked for in plain words. Resolves to a sentence saying what changed. */
  change: (instruction: string) => Promise<string>
}

/* ------------------------------------------------------------------ */
/* Scenario list                                                       */
/* ------------------------------------------------------------------ */

export function ScenarioList({
  scenarios,
  onOpen,
  onNew,
  onExamples,
}: {
  scenarios: ScenarioSummary[]
  onOpen: (id: string) => void
  onNew: () => void
  onExamples: () => void
}) {
  return (
    <Screen>
      <div className="flex min-h-full flex-col gap-9 bg-vantage-cream px-[clamp(20px,5vw,72px)] pb-12 pt-11 text-vantage-ink">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="flex flex-col gap-3">
            <Headline text="Scenarios" className="text-[clamp(36px,4.6vw,60px)] font-semibold leading-[1.06] tracking-[-0.035em]" />
            <p className="text-lg text-[#44403C]">Conversations your people can practise out loud.</p>
          </div>
          <div>
            <RoleplayButton magnetic className="min-h-[56px] text-[17px]" onClick={onNew}>
              New scenario
            </RoleplayButton>
          </div>
        </div>

        {scenarios.length > 0 && (
          <ul className="flex flex-col">
            {scenarios.map((s, i) => (
              <li key={s.id} className="border-t border-vantage-border">
                <Appear order={i + 1}>
                  <SpotlightCard
                    theme="light"
                    spotlightColor="#86EFAC"
                    spotlightSize={420}
                    intensity={0.28}
                    borderGlow={0}
                    style={{ '--spotlight-card-border': 'transparent', background: 'transparent', boxShadow: 'none' } as CSSProperties}
                    className="!rounded-lg !p-0"
                  >
                    <button
                      type="button"
                      onClick={() => onOpen(s.id)}
                      className="group flex w-full flex-wrap items-center gap-x-7 gap-y-4 rounded-lg py-5 text-left focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-vantage-action"
                    >
                      <SoundBars still progress={s.progress} className="h-[84px] w-[116px] flex-none rounded-md" />
                      <span className="flex min-w-0 flex-[3_1_300px] flex-col gap-1 transition-transform duration-300 group-hover:translate-x-1 motion-reduce:transform-none">
                        <span className="text-[23px] font-semibold tracking-[-0.015em]">{s.title}</span>
                        <span className="text-base text-vantage-stone">{s.objective}</span>
                      </span>
                      <span className="flex flex-[1.4_1_210px] flex-col gap-1">
                        <span className="text-base font-semibold">{s.status}</span>
                        <span className="text-[15px] text-vantage-stone">{s.note}</span>
                      </span>
                    </button>
                  </SpotlightCard>
                </Appear>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-7 gap-y-4 rounded-xl bg-vantage-surface px-7 py-6">
          <p className="max-w-[34em] text-[17px] leading-normal text-[#44403C]">
            {scenarios.length === 0 ? 'You don’t have any scenarios yet. ' : 'Not sure where to begin? '}
            Copy an example and change what’s different for you.
          </p>
          <RoleplayButton tone="outline" onClick={onExamples}>
            See examples
          </RoleplayButton>
        </div>
      </div>
    </Screen>
  )
}

/* ------------------------------------------------------------------ */
/* Scenario builder                                                    */
/* ------------------------------------------------------------------ */

const STEPS = ['Describe', 'Check', 'Character', 'Try it', 'Assign'] as const
const FIELD =
  'w-full resize-none rounded-none border-0 border-b-[1.5px] border-[#D6CEBD] bg-transparent px-0 pb-2 pt-1 text-vantage-ink placeholder:text-vantage-stone focus:border-vantage-forest focus:outline-none focus:ring-0'
const SECTION_TITLE = 'text-[17px] font-semibold'

const errorText = (error: unknown) => (error instanceof Error && error.message ? error.message : 'Something went wrong. Try again.')

export function ScenarioBuilder({
  examples,
  initial,
  assignees,
  assignHeading = 'Who is this round for?',
  results = [],
  trial,
  saveLabel = '',
  onDraft,
  onChange,
  onTrialOpen,
  onAssign,
  onExit,
  assignedAction,
}: {
  /** Ready-made prompts to start from. */
  examples: Array<{ id: string; name: string; prompt: string }>
  /** Pass this to edit an existing scenario. It opens on Check. */
  initial?: DraftResult & { prompt: string }
  assignees: Assignee[]
  assignHeading?: string
  /** Optional. Who sees what afterwards, in plain words. */
  results?: Array<{ who: string; what: string }>
  trial: Trial
  /** For example "Draft saved" or "Saving…". */
  saveLabel?: string
  onDraft: (prompt: string, document: File | null) => Promise<DraftResult>
  /** Called on every edit, so the parent can autosave. */
  onChange?: (draft: ScenarioDraft) => void
  onTrialOpen: (draft: ScenarioDraft) => void
  onAssign: (draft: ScenarioDraft, assignment: AssignmentInput) => Promise<void>
  onExit: () => void
  /** Shown after assigning. */
  assignedAction?: { label: string; onClick: () => void }
}) {
  const [step, setStep] = useState(initial ? 1 : 0)
  const [prompt, setPrompt] = useState(initial?.prompt ?? '')
  const [document, setDocument] = useState<File | null>(null)
  const [result, setResult] = useState<DraftResult | null>(initial ?? null)
  const [draftedFrom, setDraftedFrom] = useState(initial?.prompt ?? '')
  const [heard, setHeard] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [assigned, setAssigned] = useState(false)
  const [assignment, setAssignment] = useState<AssignmentInput>({
    assigneeId: assignees[0]?.id ?? '',
    minutes: 15,
    language: 'en',
    mode: 'practice',
    tries: null,
    dueInDays: 14,
  })

  const draft = result?.draft
  const options = result?.options
  const avatar = options?.avatars.find((a) => a.id === draft?.character.avatarId)
  const tone = options?.tones.find((t) => t.id === draft?.character.toneId)
  const assignee = assignees.find((a) => a.id === assignment.assigneeId) ?? assignees[0]

  const edit = (changes: Partial<ScenarioDraft>) => {
    if (!result) return
    const next = { ...result.draft, ...changes }
    setResult({ ...result, draft: next })
    onChange?.(next)
  }

  const goTo = (next: number) => {
    setError(null)
    if (next === 3 && draft) {
      onTrialOpen(draft)
      setHeard(true)
    }
    setStep(next)
  }

  /** Later steps open only once the earlier ones are done. A scenario must be heard before it is assigned. */
  const canOpen = (i: number) => !busy && (i === 0 || (!!draft && (i < 4 || heard)))

  const createDraft = async () => {
    // Going back to look at the prompt must not throw away edits made since.
    if (draft && prompt === draftedFrom && !document) return goTo(1)
    setBusy(true)
    setError(null)
    try {
      setResult(await onDraft(prompt.trim(), document))
      setDraftedFrom(prompt)
      setDocument(null)
      setHeard(false)
      setAssigned(false)
      setStep(1)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  const assign = async () => {
    if (!draft || !assignee) return
    setBusy(true)
    setError(null)
    try {
      await onAssign(draft, { ...assignment, assigneeId: assignee.id })
      setAssigned(true)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  // Sound bars appear one by one as the scenario takes shape.
  const progress = [0.1, 0.45, 0.8, 1, 1][step]
  const side = [
    busy
      ? { main: 'Reading what you wrote.', sub: 'This usually takes a few seconds.' }
      : { main: 'Nobody here yet.', sub: 'Describe the exercise. It comes to life as you add detail.' },
    { main: 'Here’s what we understood.', sub: 'Change anything you like. Nothing is shared until you assign it.' },
    { main: tone ? `“${tone.openingLine}”` : '', sub: draft && options ? options.pushback[draft.character.pushback] : '' },
    { main: '', sub: '' },
    assigned
      ? { main: 'Assigned.', sub: `${assignee?.name ?? 'They'} will get an invitation.` }
      : {
          main: draft?.title ?? '',
          sub: `${assignment.minutes} minutes with ${avatar?.name ?? 'the character'}. Later edits make a new version, so this round won’t change underneath anyone.`,
        },
  ][step]

  return (
    <Screen>
      <div className="flex min-h-full flex-col bg-vantage-cream text-vantage-ink">
        <div className="flex flex-wrap items-center justify-between gap-x-7 gap-y-3 border-b border-vantage-border px-[clamp(20px,4vw,56px)] py-[18px]">
          <button
            type="button"
            onClick={onExit}
            className="min-h-[44px] rounded-sm text-[15px] font-semibold text-vantage-forest hover:text-vantage-forest-deep focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-vantage-action"
          >
            All scenarios
          </button>
          <nav aria-label="Steps" className="flex flex-wrap gap-1">
            {STEPS.map((name, i) => (
              <button
                key={name}
                type="button"
                disabled={!canOpen(i)}
                aria-current={i === step ? 'step' : undefined}
                onClick={() => goTo(i)}
                className={cn(
                  'relative min-h-[44px] rounded-md px-4 text-[15px] font-semibold transition-colors duration-300 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-vantage-action focus-visible:ring-offset-2 disabled:cursor-not-allowed',
                  i === step ? 'text-white' : canOpen(i) ? 'text-vantage-forest hover:bg-vantage-surface' : 'font-medium text-vantage-stone'
                )}
              >
                {i === step && (
                  <motion.span
                    layoutId="roleplay-step"
                    aria-hidden
                    className="absolute inset-0 bg-vantage-forest"
                    style={{ borderRadius: 12 }}
                    transition={{ type: 'spring', bounce: 0.12, duration: 0.5 }}
                  />
                )}
                <span className="relative">{name}</span>
              </button>
            ))}
          </nav>
          <span aria-live="polite" className="text-[15px] text-vantage-stone">
            {saveLabel}
          </span>
        </div>

        {step === 3 && avatar ? (
          <TryStep avatarName={avatar.name} trial={trial} onDone={() => goTo(4)} />
        ) : (
          <div className="flex flex-1 flex-wrap">
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EASE }}
              className="flex min-w-0 flex-[999_1_min(100%,520px)] flex-col gap-[30px] px-[clamp(20px,4vw,56px)] pb-11 pt-10"
            >
              {step === 0 && (
                <DescribeStep prompt={prompt} onPrompt={setPrompt} document={document} onDocument={setDocument} examples={examples} disabled={busy} />
              )}
              {step === 1 && draft && <CheckStep draft={draft} onEdit={edit} />}
              {step === 2 && draft && options && <CharacterStep draft={draft} options={options} onEdit={edit} />}
              {step === 4 && (
                <AssignStep
                  heading={assignHeading}
                  assignees={assignees}
                  value={{ ...assignment, assigneeId: assignee?.id ?? '' }}
                  onChange={(next) => {
                    setAssignment(next)
                    setAssigned(false)
                  }}
                  results={results}
                  disabled={busy}
                />
              )}
            </motion.div>

            <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-6 bg-vantage-forest-deep px-8 pb-11 pt-10 text-vantage-cream">
              <SoundBars
                progress={progress}
                state={busy ? 'thinking' : step === 2 ? 'speaking' : 'calm'}
                firm={step === 2 && draft?.character.pushback === 'lot' ? 1 : 0}
                className="h-[clamp(140px,30vh,270px)] rounded-xl"
              />
              <div aria-live="polite">
                <motion.div
                  key={side.main}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, ease: EASE }}
                  className="flex flex-col gap-4"
                >
                  <p className="text-balance text-[clamp(24px,2.3vw,30px)] font-semibold leading-[1.28] tracking-[-0.02em]">
                    {busy && step === 0 ? <ShinyText text={side.main} color="#CFE6D6" shineColor="#FFFFFF" speed={3} /> : side.main}
                  </p>
                  <p className="text-base leading-relaxed text-[#CFE6D6]">{side.sub}</p>
                </motion.div>
              </div>
              <div className="mt-auto flex flex-col gap-3">
                {error && (
                  <p role="alert" className="text-base font-medium text-[#FED7AA]">
                    {error}
                  </p>
                )}
                {step === 0 && (
                  <RoleplayButton
                    magnetic
                    tone="mint"
                    className="min-h-[56px] text-[17px]"
                    disabled={busy || !prompt.trim()}
                    onClick={() => void createDraft()}
                  >
                    {busy ? 'Drafting…' : draft && prompt === draftedFrom && !document ? 'Back to my draft' : 'Draft my scenario'}
                  </RoleplayButton>
                )}
                {step === 1 && (
                  <RoleplayButton
                    magnetic
                    tone="mint"
                    className="min-h-[56px] text-[17px]"
                    disabled={!draft?.title.trim() || !draft.objective.trim() || !draft.goals.some((g) => g.text.trim())}
                    onClick={() => goTo(2)}
                  >
                    Choose the character
                  </RoleplayButton>
                )}
                {step === 2 && (
                  <RoleplayButton magnetic tone="mint" className="min-h-[56px] text-[17px]" onClick={() => goTo(3)}>
                    Try it out loud
                  </RoleplayButton>
                )}
                {step === 4 && !assigned && (
                  <ClickSpark
                    sparkColor="#86EFAC"
                    shape="dot"
                    sparkCount={12}
                    sparkRadius={46}
                    sparkSize={9}
                    duration={650}
                    disabled={busy || !assignee}
                  >
                    <RoleplayButton
                      tone="mint"
                      className="min-h-[56px] w-full text-[17px]"
                      disabled={busy || !assignee}
                      onClick={() => void assign()}
                    >
                      {busy ? 'Assigning…' : `Assign to ${assignee?.name ?? '…'}`}
                    </RoleplayButton>
                  </ClickSpark>
                )}
                {step === 4 && assigned && (
                  <>
                    {assignedAction && (
                      <RoleplayButton tone="mint" className="min-h-[56px] text-[17px]" onClick={assignedAction.onClick}>
                        {assignedAction.label}
                      </RoleplayButton>
                    )}
                    <RoleplayButton tone="onDark" onClick={onExit}>
                      Back to all scenarios
                    </RoleplayButton>
                  </>
                )}
              </div>
            </aside>
          </div>
        )}
      </div>
    </Screen>
  )
}

function StepHeading({ children }: { children: string }) {
  return <Headline text={children} className="max-w-[14em] text-[clamp(32px,4vw,50px)] font-semibold leading-[1.08] tracking-[-0.035em]" />
}

function DescribeStep({
  prompt,
  onPrompt,
  document,
  onDocument,
  examples,
  disabled,
}: {
  prompt: string
  onPrompt: (value: string) => void
  document: File | null
  onDocument: (file: File | null) => void
  examples: Array<{ id: string; name: string; prompt: string }>
  disabled: boolean
}) {
  const file = useRef<HTMLInputElement>(null)
  return (
    <>
      <StepHeading>What do you want them to get better at?</StepHeading>
      <textarea
        aria-label="Describe the exercise"
        rows={6}
        value={prompt}
        disabled={disabled}
        maxLength={4000}
        placeholder="For example: help our front desk calm an upset caller and book a visit, without promising a price."
        onChange={(e) => onPrompt(e.target.value)}
        className="w-full resize-none rounded-xl border-2 border-vantage-forest bg-white px-7 py-6 text-[clamp(19px,1.9vw,23px)] leading-normal placeholder:text-vantage-muted focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-vantage-action focus-visible:ring-offset-2"
      />
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="mr-1 text-base text-vantage-stone">Or start from</span>
        {examples.map((example) => (
          <Choice key={example.id} selected={prompt === example.prompt} disabled={disabled} onClick={() => onPrompt(example.prompt)}>
            {example.name}
          </Choice>
        ))}
        <Choice selected={!!document} disabled={disabled} onClick={() => (document ? onDocument(null) : file.current?.click())}>
          {document ? `${document.name} added. Remove` : 'Add a document'}
        </Choice>
        <input
          ref={file}
          type="file"
          accept=".pdf,.docx,.txt,.md"
          className="hidden"
          onChange={(e) => {
            onDocument(e.target.files?.[0] ?? null)
            e.target.value = ''
          }}
        />
      </div>
      <p className="max-w-[36em] text-[17px] leading-relaxed text-[#44403C]">
        Leave out real names and case details, so one scenario works for everyone.
      </p>
    </>
  )
}

function CheckStep({ draft, onEdit }: { draft: ScenarioDraft; onEdit: (changes: Partial<ScenarioDraft>) => void }) {
  const objectiveId = useId()
  return (
    <>
      <div className="flex flex-col gap-2.5">
        <input
          aria-label="Title"
          value={draft.title}
          maxLength={120}
          onChange={(e) => onEdit({ title: e.target.value })}
          className={cn(FIELD, 'text-[clamp(32px,3.7vw,46px)] font-semibold tracking-[-0.035em]')}
        />
        <textarea
          aria-label="Description"
          rows={2}
          value={draft.description}
          onChange={(e) => onEdit({ description: e.target.value })}
          className={cn(FIELD, 'text-lg leading-normal text-[#44403C]')}
        />
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-x-11 gap-y-8">
        <div className="flex flex-col gap-2.5">
          <label htmlFor={objectiveId} className={cn(SECTION_TITLE, 'text-vantage-forest')}>
            Objective
          </label>
          <textarea
            id={objectiveId}
            rows={4}
            value={draft.objective}
            onChange={(e) => onEdit({ objective: e.target.value })}
            className={cn(FIELD, 'text-2xl font-semibold leading-snug tracking-[-0.015em]')}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <h2 className={cn(SECTION_TITLE, 'mb-1 text-vantage-forest')}>Goals we’ll score</h2>
          <AnimatePresence initial={false}>
            {draft.goals.map((goal, i) => (
              <motion.div
                key={goal.id}
                layout="position"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.28, ease: EASE }}
                className="flex items-center overflow-hidden gap-2 border-b border-vantage-border focus-within:border-vantage-forest"
              >
                <input
                  aria-label={`Goal ${i + 1}`}
                  value={goal.text}
                  placeholder="Something you could hear them do"
                  onChange={(e) => onEdit({ goals: draft.goals.map((g) => (g.id === goal.id ? { ...g, text: e.target.value } : g)) })}
                  className="min-w-0 flex-1 border-0 bg-transparent px-0 py-2.5 text-[17px] placeholder:text-vantage-stone focus:outline-none focus:ring-0"
                />
                <button
                  type="button"
                  aria-label={`Remove goal ${i + 1}`}
                  onClick={() => onEdit({ goals: draft.goals.filter((g) => g.id !== goal.id) })}
                  className="min-h-[44px] min-w-[44px] rounded-sm text-[15px] font-medium text-vantage-stone hover:text-[#9A3412] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-vantage-action"
                >
                  Remove
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
          <button
            type="button"
            onClick={() => onEdit({ goals: [...draft.goals, { id: `goal-${Date.now()}`, text: '' }] })}
            className="min-h-[44px] self-start rounded-sm text-[15px] font-semibold text-vantage-forest focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-vantage-action"
          >
            Add a goal
          </button>
        </div>
      </div>

      {draft.questions.map((question) => (
        <div key={question.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3.5 rounded-[18px] bg-[#D3F0DD] px-6 py-5">
          <p className="flex-[1_1_280px] text-lg font-semibold leading-normal text-vantage-forest-deep">
            {question.answer === null ? `You didn’t say: ${question.text}` : question.text.charAt(0).toUpperCase() + question.text.slice(1)}
          </p>
          <div className="flex flex-wrap gap-2">
            {question.options.map((option) => (
              <Choice
                key={option}
                selected={question.answer === option}
                className={question.answer === option ? undefined : 'border-vantage-forest bg-white text-vantage-forest hover:bg-vantage-pale'}
                onClick={() => onEdit({ questions: draft.questions.map((q) => (q.id === question.id ? { ...q, answer: option } : q)) })}
              >
                {option}
              </Choice>
            ))}
          </div>
        </div>
      ))}

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-x-11 gap-y-6">
        <section className="flex flex-col gap-2">
          <h2 className={SECTION_TITLE}>What’s true</h2>
          <p className="text-[15px] text-vantage-stone">Only the scoring sees this</p>
          <ul className="flex flex-col gap-2">
            {draft.scoringFacts.map((fact) => (
              <li key={fact} className="text-[17px] text-[#44403C]">
                {fact}
              </li>
            ))}
          </ul>
        </section>
        <section className="flex flex-col gap-2">
          <h2 className={cn(SECTION_TITLE, 'text-[#9A3412]')}>It must never</h2>
          <ul className="flex flex-col gap-2">
            {draft.limits.map((limit) => (
              <li key={limit.text} className="text-[17px] text-[#44403C]">
                {limit.text}
                {limit.locked && <span className="text-[15px] text-vantage-stone"> (always on)</span>}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  )
}

function CharacterStep({
  draft,
  options,
  onEdit,
}: {
  draft: ScenarioDraft
  options: CharacterOptions
  onEdit: (changes: Partial<ScenarioDraft>) => void
}) {
  const backstoryId = useId()
  const c = draft.character
  const set = (changes: Partial<ScenarioDraft['character']>) => onEdit({ character: { ...c, ...changes } })
  return (
    <>
      <StepHeading>Who will they talk to?</StepHeading>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,180px),1fr))] gap-4">
        {options.avatars.map((avatar, i) => {
          const on = avatar.id === c.avatarId
          return (
            <button
              key={avatar.id}
              type="button"
              aria-pressed={on}
              onClick={() => set({ avatarId: avatar.id })}
              className={cn(
                'flex flex-col overflow-hidden rounded-xl text-left transition duration-300 active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-vantage-action focus-visible:ring-offset-[3px] focus-visible:ring-offset-vantage-cream',
                on
                  ? 'bg-vantage-forest text-white ring-[3px] ring-vantage-forest ring-offset-[3px] ring-offset-vantage-cream'
                  : 'bg-vantage-surface hover:bg-[#EBE4D6]'
              )}
            >
              <span className="relative flex h-44 w-full items-center justify-center overflow-hidden">
                <SoundBars aroundPicture span={0.96} state={on ? 'speaking' : 'thinking'} className="!absolute inset-0" />
                <motion.span
                  animate={{ scale: on ? 1.08 : 1 }}
                  transition={{ type: 'spring', bounce: 0.2, duration: 0.5 }}
                  className={cn('relative block h-24 w-24 overflow-hidden rounded-full', ['bg-[#1D5A35]', 'bg-[#2B6B45]', 'bg-[#174A2B]'][i % 3])}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {avatar.imageUrl && <img src={avatar.imageUrl} alt="" className="h-full w-full object-cover" />}
                </motion.span>
              </span>
              <span className="flex flex-col gap-0.5 px-[18px] pb-[18px] pt-3.5">
                <span className="text-lg font-semibold">{avatar.name}</span>
                <span className={cn('text-[15px]', on ? 'text-[#DDEBE1]' : 'text-vantage-stone')}>{avatar.voice}</span>
              </span>
            </button>
          )
        })}
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-x-11 gap-y-6">
        <OptionGroup
          label="Tone"
          value={c.toneId}
          options={options.tones.map((t) => [t.id, t.label] as const)}
          onChange={(toneId) => set({ toneId })}
        />
        <OptionGroup
          label="How hard they push back"
          value={c.pushback}
          options={
            [
              ['little', 'A little'],
              ['some', 'Some'],
              ['lot', 'A lot'],
            ] as const
          }
          onChange={(pushback) => set({ pushback })}
        />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={backstoryId} className={SECTION_TITLE}>
          Who they are, and what they want
        </label>
        <textarea
          id={backstoryId}
          rows={3}
          value={c.backstory}
          onChange={(e) => set({ backstory: e.target.value })}
          className={cn(FIELD, 'text-lg leading-relaxed')}
        />
      </div>
    </>
  )
}

function OptionGroup<T extends string | number | null>({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string
  value: T
  options: ReadonlyArray<readonly [T, string]>
  onChange: (value: T) => void
  disabled?: boolean
}) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className={SECTION_TITLE}>{label}</h2>
      <OptionPills label={label} value={value} options={options} onChange={onChange} disabled={disabled} />
    </div>
  )
}

const QUICK_CHANGES = ['Ask shorter questions', 'Push harder', 'Slow down', 'Sound warmer']

function TryStep({ avatarName, trial, onDone }: { avatarName: string; trial: Trial; onDone: () => void }) {
  const [instruction, setInstruction] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const change = async (text: string) => {
    if (!text.trim() || busy) return
    setBusy(true)
    setNote('')
    try {
      setNote(await trial.change(text.trim()))
      setInstruction('')
    } catch (e) {
      setNote(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-1 flex-wrap bg-vantage-forest-deep text-vantage-cream">
      <SoundBars
        {...trial.manner}
        state={busy ? 'thinking' : 'speaking'}
        level={busy ? undefined : trial.level}
        label={`Sound bars that rise while ${avatarName} talks`}
        className="min-h-[220px] flex-[1_1_340px]"
      />
      <div className="flex min-w-0 flex-[1.45_1_min(100%,440px)] flex-col justify-between gap-8 px-[clamp(22px,5vw,64px)] py-10">
        <div className="flex flex-col gap-5">
          <p className="text-[17px] font-medium text-vantage-mint">
            {busy ? (
              <ShinyText text={`Changing ${avatarName}`} color="#86EFAC" shineColor="#F0FDF4" speed={3} />
            ) : (
              `${avatarName} is speaking. Only you can hear this.`
            )}
          </p>
          <div aria-live="polite">
            <Headline
              text={trial.line}
              className="min-h-[3.3em] max-w-[14em] text-[clamp(30px,3.7vw,46px)] font-semibold leading-[1.12] tracking-[-0.03em]"
            />
          </div>
        </div>
        <div className="flex flex-col gap-4">
          <h2 className="text-xl font-semibold">Not quite right? Say what to change.</h2>
          <div className="flex flex-wrap gap-2">
            {QUICK_CHANGES.map((text) => (
              <Choice key={text} dark selected={false} disabled={busy} onClick={() => void change(text)}>
                {text}
              </Choice>
            ))}
          </div>
          <form
            className="flex flex-wrap gap-2.5"
            onSubmit={(e) => {
              e.preventDefault()
              void change(instruction)
            }}
          >
            <input
              aria-label="Describe a change"
              placeholder="Or describe it in your own words"
              value={instruction}
              maxLength={500}
              onChange={(e) => setInstruction(e.target.value)}
              className="min-h-[54px] min-w-0 flex-[1_1_240px] rounded-[14px] border-[1.5px] border-[#5E9172] bg-[#0A3219] px-[18px] text-[17px] text-vantage-cream placeholder:text-[#B5D3BF] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-vantage-mint"
            />
            {instruction.trim() && (
              <RoleplayButton type="submit" tone="cream" disabled={busy}>
                Change it
              </RoleplayButton>
            )}
          </form>
          <p aria-live="polite" className="min-h-[1.5em] text-base text-[#CFE6D6]">
            {note && (
              <motion.span key={note} className="block" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
                {note}
              </motion.span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <RoleplayButton tone="mint" className="min-h-[56px] text-[17px]" disabled={busy} onClick={onDone}>
            Sounds right
          </RoleplayButton>
          <RoleplayButton tone="onDark" className="min-h-[56px] text-[17px]" disabled={busy} onClick={trial.next}>
            Hear the next line
          </RoleplayButton>
        </div>
      </div>
    </div>
  )
}

function AssignStep({
  heading,
  assignees,
  value,
  onChange,
  results,
  disabled,
}: {
  heading: string
  assignees: Assignee[]
  value: AssignmentInput
  onChange: (value: AssignmentInput) => void
  results: Array<{ who: string; what: string }>
  disabled: boolean
}) {
  const set = (changes: Partial<AssignmentInput>) => onChange({ ...value, ...changes })
  return (
    <>
      <StepHeading>{heading}</StepHeading>
      {assignees.length === 0 && <p className="text-lg text-[#44403C]">There’s nobody to assign this to yet. Add a person first, then come back.</p>}
      <div role="group" aria-label="People" className="flex flex-col gap-2.5">
        {assignees.map((person) => {
          const on = person.id === value.assigneeId
          return (
            <button
              key={person.id}
              type="button"
              aria-pressed={on}
              disabled={disabled}
              onClick={() => set({ assigneeId: person.id })}
              className={cn(
                'relative flex flex-wrap items-center justify-between gap-x-5 gap-y-1.5 rounded-[18px] border-2 border-vantage-border px-[22px] py-[18px] text-left transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-vantage-action focus-visible:ring-offset-2',
                !on && 'hover:bg-vantage-surface'
              )}
            >
              {on && (
                <motion.span
                  layoutId="roleplay-assignee"
                  aria-hidden
                  className="absolute -inset-0.5 border-2 border-vantage-forest bg-white"
                  style={{ borderRadius: 18 }}
                  transition={{ type: 'spring', bounce: 0.12, duration: 0.45 }}
                />
              )}
              <span className="relative text-[19px] font-semibold">{person.name}</span>
              <span className="relative text-base text-vantage-stone">{person.detail}</span>
            </button>
          )
        })}
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-x-11 gap-y-6">
        <OptionGroup
          label="Length"
          disabled={disabled}
          value={value.minutes}
          options={
            [
              [8, '8 min'],
              [15, '15 min'],
              [25, '25 min'],
            ] as const
          }
          onChange={(minutes) => set({ minutes })}
        />
        <OptionGroup
          label="Language"
          disabled={disabled}
          value={value.language}
          options={
            [
              ['en', 'English'],
              ['es', 'Spanish'],
            ] as const
          }
          onChange={(language) => set({ language })}
        />
        <OptionGroup
          label="Kind of round"
          disabled={disabled}
          value={value.mode}
          options={
            [
              ['practice', 'Practice'],
              ['exam', 'Exam'],
            ] as const
          }
          onChange={(mode) => set({ mode })}
        />
        <OptionGroup
          label="Tries"
          disabled={disabled}
          value={value.tries}
          options={
            [
              [null, 'No limit'],
              [1, 'Just one'],
            ] as const
          }
          onChange={(tries) => set({ tries })}
        />
        <OptionGroup
          label="Finish by"
          disabled={disabled}
          value={value.dueInDays}
          options={
            [
              [7, 'One week'],
              [14, 'Two weeks'],
              [null, 'No date'],
            ] as const
          }
          onChange={(dueInDays) => set({ dueInDays })}
        />
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-4">
        {results.map((r) => (
          <div key={r.who} className="flex flex-col gap-1.5 rounded-[18px] bg-vantage-surface px-[22px] py-5">
            <p className={SECTION_TITLE}>{r.who}</p>
            <p className="text-base leading-normal text-[#44403C]">{r.what}</p>
          </div>
        ))}
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Demo: made-up data and people. Delete once wired up.                */
/* ------------------------------------------------------------------ */

type DemoScenario = DraftResult & { prompt: string; lines: string[]; assignees: Assignee[]; results: Array<{ who: string; what: string }> }

const goals = (...texts: string[]) => texts.map((text, i) => ({ id: `goal-${i + 1}`, text }))
const LOCKED = [
  { text: 'Suggest what to say', locked: true },
  { text: 'Give legal or medical advice', locked: true },
]

const DEMO_INTERVIEW: DemoScenario = {
  prompt:
    'Get a couple ready for their marriage-based green card interview. They should answer truthfully and briefly, stay calm when they’re pressed, and say so when they don’t remember.',
  draft: {
    title: 'The marriage interview',
    description: 'A couple’s green card interview at a USCIS field office, one spouse at a time.',
    objective: 'Answer truthfully and clearly under oath, and stay calm when pressed.',
    goals: goals(
      'Answers the question, then stops',
      'Says “I don’t remember” honestly',
      'Gives dates and places clearly',
      'Keeps a steady pace under pressure'
    ),
    scoringFacts: ['How these interviews usually run', 'What officers commonly ask about'],
    limits: [...LOCKED, { text: 'Predict the decision', locked: false }],
    questions: [{ id: 'together', text: 'should the officer question both spouses?', options: ['One at a time', 'Together'], answer: null }],
    character: {
      avatarId: 'reyes',
      toneId: 'formal',
      pushback: 'some',
      backstory:
        'A USCIS officer with a full morning of interviews. They want to be satisfied that the marriage is real, and they notice when answers don’t line up.',
    },
  },
  options: {
    avatars: [
      { id: 'reyes', name: 'Officer Reyes', voice: 'Low, even voice' },
      { id: 'blake', name: 'Officer Blake', voice: 'Brisk, clear voice' },
      { id: 'lin', name: 'Officer Lin', voice: 'Quiet, precise voice' },
    ],
    tones: [
      { id: 'polite', label: 'Polite', openingLine: 'Good morning. Thank you both for coming in. Shall we begin?' },
      { id: 'formal', label: 'Formal', openingLine: 'Good morning. Before we begin, I’ll place you under oath.' },
      { id: 'impatient', label: 'Impatient', openingLine: 'Good morning. I have a full schedule, so let’s get started.' },
    ],
    pushback: {
      little: 'Accepts most answers and moves on.',
      some: 'Follows up when an answer is unclear.',
      lot: 'Questions most answers and comes back to earlier ones.',
    },
  },
  lines: ['How did you and your spouse first meet?', 'You said it was a party. Whose party was it?', 'And who proposed?'],
  assignees: [
    { id: 'maria', name: 'Maria Lopez', detail: 'First round' },
    { id: 'daniel', name: 'Daniel Lopez', detail: 'One round done' },
  ],
  results: [{ who: 'They see', what: 'Coaching on how they answered.' }],
}

const DEMO_CALLER: DemoScenario = {
  prompt:
    'Our front desk struggles when a patient calls angry about a long wait. I want them to calm the caller and book a visit, without promising a price.',
  draft: {
    title: 'The upset caller',
    description: 'A patient has waited too long for a call back and wants answers now.',
    objective: 'Calm the caller and book a visit, without promising a price.',
    goals: goals('Acknowledges the wait', 'Offers a time and confirms it', 'Reads the details back', 'Promises no price'),
    scoringFacts: ['The clinic’s hours and booking rules', 'Which visits need insurance details'],
    limits: [...LOCKED, { text: 'Quote a price', locked: false }],
    questions: [{ id: 'doctor', text: 'what if they ask to speak to a doctor?', options: ['Take a message', 'Transfer them'], answer: null }],
    character: {
      avatarId: 'dana',
      toneId: 'frustrated',
      pushback: 'some',
      backstory: 'A patient who has called three times about the same problem. They want someone to take them seriously and give them a time.',
    },
  },
  options: {
    avatars: [
      { id: 'dana', name: 'Dana', voice: 'Tense, quick voice' },
      { id: 'sam', name: 'Sam', voice: 'Tired, flat voice' },
      { id: 'alex', name: 'Alex', voice: 'Warm, chatty voice' },
    ],
    tones: [
      { id: 'worried', label: 'Worried', openingLine: 'Hi, sorry to call again. I’m getting a bit worried.' },
      { id: 'frustrated', label: 'Frustrated', openingLine: 'This is the third time I’ve called today. Is anyone going to help me?' },
      { id: 'abrupt', label: 'Abrupt', openingLine: 'Finally. I need an appointment. Today.' },
    ],
    pushback: {
      little: 'Settles as soon as someone listens.',
      some: 'Settles once the wait is acknowledged.',
      lot: 'Stays upset until there’s a firm time.',
    },
  },
  lines: ['Why did nobody call me back?', 'Fine. When can you see me?', 'And how much is that going to cost?'],
  assignees: [
    { id: 'desk', name: 'Front desk team', detail: '6 people' },
    { id: 'starters', name: 'New starters', detail: '2 people' },
  ],
  results: [{ who: 'They see', what: 'What went well, and one thing to practise.' }],
}

const DEMO_LIST: ScenarioSummary[] = [
  {
    id: 'interview',
    title: 'The marriage interview',
    objective: DEMO_INTERVIEW.draft.objective,
    status: 'In use, version 3',
    note: '2 rounds under way still use version 2',
    progress: 0.8,
  },
  {
    id: 'caller',
    title: 'The upset caller',
    objective: DEMO_CALLER.draft.objective,
    status: 'In use, version 1',
    note: '6 people assigned',
    progress: 0.62,
  },
]

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function DemoBuilder({ start, onExit, onSeeClient }: { start?: DemoScenario; onExit: () => void; onSeeClient: () => void }) {
  const [scenario, setScenario] = useState(start ?? DEMO_INTERVIEW)
  const [line, setLine] = useState(0)
  const [manner, setManner] = useState<Trial['manner']>({})
  return (
    <ScenarioBuilder
      examples={[
        { id: 'interview', name: 'Marriage interview', prompt: DEMO_INTERVIEW.prompt },
        { id: 'caller', name: 'Upset caller', prompt: DEMO_CALLER.prompt },
      ]}
      initial={start}
      assignees={scenario.assignees}
      results={scenario.results}
      saveLabel="Demo, nothing is saved"
      trial={{
        line: scenario.lines[line % scenario.lines.length],
        next: () => setLine((n) => n + 1),
        manner,
        change: async (instruction) => {
          await wait(900)
          setManner(
            /warm|kind|gentl/i.test(instruction)
              ? { warm: 1 }
              : /hard|tough|firm/i.test(instruction)
                ? { firm: 1 }
                : /slow/i.test(instruction)
                  ? { pace: 0.6 }
                  : {}
          )
          return `Done: “${instruction}”. In the demo the lines stay the same.`
        },
      }}
      onDraft={async (prompt) => {
        await wait(1200)
        const next = /caller|desk|patient|phone/i.test(prompt) ? DEMO_CALLER : DEMO_INTERVIEW
        setScenario(next)
        return next
      }}
      onTrialOpen={() => {
        setLine(0)
        setManner({})
      }}
      onAssign={() => wait(700).then(() => undefined)}
      onExit={onExit}
      assignedAction={scenario === DEMO_INTERVIEW ? { label: 'See what Maria sees', onClick: onSeeClient } : undefined}
    />
  )
}

/** Every screen, connected. Put this on a private route to try the experience. */
export function RoleplayDemo() {
  const [view, setView] = useState<'list' | 'builder' | 'client'>('list')
  const [start, setStart] = useState<DemoScenario | undefined>()
  const tab = view === 'builder' ? 'list' : view
  return (
    <div className="flex min-h-[100dvh] flex-col">
      <div role="group" aria-label="Demo view" className="flex flex-wrap items-center gap-2 border-b border-vantage-border bg-white px-5 py-2.5">
        {(
          [
            ['list', 'Practice'],
            ['client', 'Client'],
          ] as const
        ).map(([id, name]) => (
          <Choice key={id} selected={tab === id} onClick={() => setView(id)}>
            {name}
          </Choice>
        ))}
      </div>
      <div className="flex flex-1 flex-col [&>*]:flex-1">
        {view === 'list' && (
          <ScenarioList
            scenarios={DEMO_LIST}
            onOpen={(id) => {
              setStart(id === 'caller' ? DEMO_CALLER : DEMO_INTERVIEW)
              setView('builder')
            }}
            onNew={() => {
              setStart(undefined)
              setView('builder')
            }}
            onExamples={() => {
              setStart(undefined)
              setView('builder')
            }}
          />
        )}
        {view === 'builder' && <DemoBuilder start={start} onExit={() => setView('list')} onSeeClient={() => setView('client')} />}
        {view === 'client' && <RoleplayClientDemo />}
      </div>
    </div>
  )
}
