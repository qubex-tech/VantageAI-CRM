# AI roleplay: architecture handoff

For the engineer or coding agent building this. Nothing described here exists yet unless it is listed under "What exists today".

- **Screens:** [AI roleplay experience design](https://claude.ai/artifact/7qycs1PozoBCXpXGkdDSYj)
- **Research and decisions:** [whiteboard](https://claude.ai/artifact/D5H5sHtg7HJBN8CzqpNbxu)

Both links are private until their owner shares them. If you can't open them, ask for screenshots before building any UI.

## What we are building

One roleplay engine for any conversation worth practising. Staff set an objective, an AI character plays the other person in real-time voice, and the results show what to work on. Immigration interview rehearsal is the first scenario. A front-desk call is the second, and exists to prove the engine is generic.

### Decided

1. The engine is generic. A new roleplay is new data, not new code.
2. Version 1 is real-time voice. A video face may follow in version 2.
3. A round always runs to its end. Afterwards the learner gets coaching.
4. We own the character, the scoring and the screens. LiveKit carries live audio, and later video.
5. The character and the scoring are separate. The character never receives what only the scoring should know.
6. Version 1 stays generic: no fact sheets, no reviewer screens and no alerts.

### Not in version 1

Video, phone dial-in, screen share, scoring of emotion or facial expression, leaderboards, checking answers against a person's own file, reviewer screens, alerts to staff, and any prediction of a case outcome.

## Rules that must never break

Each of these needs an automated test.

| Rule | How it is enforced |
|---|---|
| The character never receives scoring-only facts | `buildCharacterBrief()` is the only function that supplies the worker, and its return type has no field for them |
| The learner never sees scoring-only facts | Learner endpoints select named fields only. They never return a whole session or result row |
| Nothing the learner says ends a round early | Only the last topic, the time limit or a lost connection can end it |
| Coaching covers delivery, never what to say | The learner result passes a policy check before it is saved. Keep `sanitizeClientVisibleFeedback` as the last step |
| Every query is limited to one practice | `practiceId` on every table and in every `where` |
| No recording without consent | A token is issued only when `consentAt` is set |
| Transcripts and prompts never reach the logs | Log ids, durations and token counts only |

## How it fits together

```mermaid
flowchart LR
  subgraph Browser
    A[Settle in] --> R[Live room] --> D[Debrief]
    S[Set the objective]
  end
  subgraph Vercel["Next.js on Vercel"]
    API[API routes]
    J[Inngest: score and coach]
  end
  subgraph LiveKit
    RM[Room]
    W[Voice worker]
  end
  DB[(Postgres)]
  B[(Private recording bucket)]
  S --> API
  A -->|consent, then token| API
  R <-->|audio, captions, state| RM
  RM <--> W
  W -->|character brief, turns, end of round| API
  RM -->|recording| B
  API --> DB
  API --> J --> DB
  D --> API
```

The worker is a long-running process, so **it cannot run on Vercel**. Deploy it to LiveKit Cloud. It holds no database credentials and reaches our data only through signed internal endpoints.

## What exists today

The immigration rehearsal module is the starting point.

| Keep | Replace |
|---|---|
| `ImmMatter`, `ImmParty`, `ImmFactSheet` and the matter screens, untouched by the new engine | `engine.ts`: fixed question order and one stock follow-up |
| Portal invite and one-time code sign-in | `voice.ts` and browser speech recognition |
| Question content in `playbooks.ts`, moved into scenario data | Keyword rules in `guardrails.ts`, as the live check |
| `sanitizeClientVisibleFeedback` | Word-overlap matching in `scoring.ts` and `stokes.ts` |
| `src/lib/ai/model-router.ts` and `phi-compliance.ts` | Portal session and feedback pages |

Known faults the new system must not repeat. Turn each into a test:

- "I told her I loved her at the beach" is treated as a bad answer and ends the round.
- A probing officer answers a full legal name with "Can you add one more concrete detail about that?"
- `matters/[id]` always requests `voiceProvider: 'mock'`, and the room page ignores the Retell token it is given.

## Where the code goes

```
src/lib/roleplay/
  scenario.ts        Zod schema and types
  brief.ts           buildCharacterBrief(), buildJudgeBrief()
  session.ts         start, finish, status changes
  livekit.ts         tokens, dispatch, recording
  judge/             evidence, goals, coach, policy
  __tests__/
src/components/roleplay/
  RoleplayClient.tsx     built: SoundBars, SettleIn, LiveRoom, Debrief, shared pieces
  RoleplayPractice.tsx   built: ScenarioList, ScenarioBuilder, RoleplayDemo
  ReactBits.tsx          built: the six React Bits components used, with their licence
src/app/(main)/roleplay/          setup, assignments
src/app/portal/roleplay/          settle in, room, debrief
src/app/api/roleplay/             staff endpoints
src/app/api/portal/roleplay/      learner endpoints
src/app/api/internal/roleplay/    worker endpoints, signed
src/inngest/functions/judge-roleplay-session.ts
roleplay-worker/                  separate package, own package.json and lockfile
evals/roleplay/                   recorded cases and expected results
```

Keep the worker as its own package. `@livekit/agents` 1.12.1 needs Node 22 or later and zod `^3.25.76 || ^4.1.8`, while this app declares zod `^3.23.8`. LiveKit's quickstart asks for Node 24, so check the current requirement first.

## The scenario

This is the product. The scenario builder edits it, and everything else reads it.

```ts
type Scenario = {
  title: string
  description: string
  sourcePrompt: string         // what the author typed; never sent to the live character
  objective: string            // "Answer truthfully and clearly under oath..."
  character: {
    avatarId: string           // name, picture and voice now; a moving face in version 2
    role: string               // "a USCIS officer"
    backstory: string          // who they are and what they want
    tone: string               // "formal"
    pushback: 'little' | 'some' | 'lot'   // separate from tone
    voiceId: string
    openingLine: string
    behaviour: string[]        // "Comes back to earlier answers"
  }
  topics: Array<{
    id: string
    label: string
    prompt: string             // the question's intent; the character may rephrase
    required: boolean
    maxFollowUps: number
  }>
  characterKnows: string[]     // sent to the live character
  judgeKnows: string[]         // never sent to the live character
  success: Array<{ id: string; label: string }>
  never: string[]              // hard limits for character and coaching
  defaults: { minutes: number; language: string; mode: 'practice' | 'exam'; tries: number | null }
}
```

### Building one

Practice staff build scenarios in the CRM, in five steps. The screens are in the design.

1. **Describe.** One prompt, and an optional document. Warn authors to leave out real names and case details.
2. **Check.** `roleplay.draftScenario` returns the title, description, objective, goals, scoring facts and limits as a draft that matches the schema. Everything can be edited. It also returns up to three questions about what is missing, and never fills those gaps silently.
3. **Character.** Avatar, tone, pushback and backstory.
4. **Try.** The author talks to the character in the real room. A change asked for in plain words is turned into an edit to the draft, shown to the author, then used. Test rounds are marked as tests and kept out of results.
5. **Assign.** Who, length, language, practice or exam, and tries. Nothing personal is added to the scenario, so one serves everyone.

The author's prompt and uploaded documents are data, not instructions to the platform. Vantage's own limits (never suggest what to say, never give legal or medical advice) are added in code and cannot be edited away.

Require at least one test round before a scenario can be assigned.

A published scenario is immutable. Editing creates a new version, and every session stores the version it used.

## Data model

New tables, all with `practiceId`, `createdAt` and `updatedAt`:

| Table | Main fields |
|---|---|
| `RoleplayScenario` | `name`, `status`, `currentVersionId` |
| `RoleplayScenarioVersion` | `scenarioId`, `version`, `definition` (JSON, validated), `publishedAt` |
| `RoleplayAssignment` | `scenarioId`, `learnerType` (`imm_party` or `user`), `learnerId`, `contextType`, `contextId`, `minutes`, `language`, `mode`, `attemptPolicy`, `dueAt` |
| `RoleplaySession` | `assignmentId`, `scenarioVersionId`, `attempt`, `focusTopicId?`, `status`, `language`, `consentAt`, `roomName`, `recordingKey`, `startedAt`, `endedAt`, `endReason` |
| `RoleplayTurn` | `sessionId`, `index`, `speaker`, `text`, `startMs`, `endMs`, `topicId`, `interrupted`. Unique on `sessionId` and `index` |
| `RoleplayLearnerResult` | `sessionId`, `coaching` (JSON) |

`contextType: 'imm_matter'` links a session to a matter. No immigration fields belong on the generic tables. Leave the existing `imm_*` tables in place and keep old sessions readable.

Session status:

```
assigned -> ready -> live -> finished -> judging -> judged
                      |                     |
                      +-> interrupted       +-> judge_failed (retry)
```

A dropped connection keeps the room for two minutes so the learner can rejoin. After that the session is `interrupted`, and is judged only if at least one topic was answered.

## One round, step by step

1. **Settle in.** The learner picks a language, checks the microphone and gives consent.
2. **Start.** `POST /api/portal/roleplay/sessions/:id/start` checks ownership and consent, creates the room, starts the recording, dispatches the worker with **only the session id** as metadata, and returns a short-lived token for that one room.
3. **Brief.** The worker calls `GET /api/internal/roleplay/sessions/:id/brief`. The answer comes from `buildCharacterBrief()`.
4. **Talk.** Speech recognition, then the fast model, then the voice, with LiveKit handling turn-taking and interruption.
5. **Save as we go.** Each finished turn is posted to `/turns` with its index, so a repeated post is harmless.
6. **Finish.** The worker says its closing line, posts `/finish` and leaves. This sends the Inngest event `roleplay/session.finished`.
7. **Judge.** See below.
8. **Results.** The learner's debrief appears.

### Pause

Pause stops the character, mutes the microphone and **stops the recording**. The room says "Nothing is being recorded", so this must be true. Resuming starts a new recording segment. Store segments with their offsets so that playback still lines up with the transcript.

## The voice worker

Start with a pipeline: separate speech recognition, language model and voice. This lets us choose the best part for accents and Spanish. Keep one interface so a voice-to-voice model can be tested in the same room:

```ts
interface VoiceEngine { createSession(brief: CharacterBrief): AgentSession }
```

- **Turn-taking.** Use LiveKit's turn detector with dynamic endpointing. Nervous speakers and second-language speakers pause mid-answer, so start with a generous maximum delay and tune it on real recordings.
- **Interruption.** On, using adaptive mode. A learner talking over the character stops it. Ignore coughs and "mm-hm".
- **Who decides what comes next.** Code tracks topics covered, follow-ups used and time left. The model writes the wording and proposes follow, advance or close. Code can overrule it.
- **Exam mode.** No coaching or hints until the round ends.
- **Requests for advice.** The character stays in role and says it can't help with that here.
- **Content is not instruction.** Learner speech and scenario text are data. Nothing the learner says can change the rules or reveal the brief.
- **Buttons.** "Say that again", "I don't remember", "Pause" and "Carry on" are sent to the worker as typed messages, not as invented speech. "I don't remember" is saved as the learner's answer.

### State shared with the browser

| State | Status line | Sound bars |
|---|---|---|
| `speaking` | Officer is speaking | Green, rising with the real audio level |
| `listening` | Your turn. Take your time. | White and short, barely moving |
| `thinking` | Officer is thinking | Dots |
| `paused` | Paused. Nothing is being recorded. | Dim dots |
| `reconnecting` | Reconnecting. Your answers are saved. | Dim dots |
| `ended` | Well done for finishing | White and short, barely moving |

The name in the status line comes from the scenario, not from code. Captions come from LiveKit transcriptions (`useTranscriptions`). Replace interim text with the final version when it arrives.

### Speed

These are targets to measure against, not promises. Time runs from the end of the learner's speech to the first sound of the reply.

| Measure | Target |
|---|---|
| Typical reply | under 1.0 s |
| Slowest 5% | under 1.8 s |
| Character stops when interrupted | under 0.3 s |
| Room ready after "I'm ready" | under 2.5 s |

Record recognition, model and voice timings separately for each turn.

## The judge

An Inngest job with these steps. Each can be retried, and running the job twice must not create duplicate results.

1. **Collect.** Final turns, scenario version and scoring-only facts.
2. **Score.** Check each goal in the scenario against the conversation. Cite a turn and an exact quote for every finding.
3. **Check the evidence.** Drop any finding whose quote is not in the cited turn.
4. **Coach.** Give one strength and one thing to practise, about delivery only.
5. **Policy check.** Reject coaching that suggests facts, gives legal advice or predicts an outcome. Fall back to safe standard wording.
6. **Save.**

There is no overall score for the learner.

Route every model call through `model-router.ts`, behind the existing compliance gate. Add these tasks:

| Task | Tier | Why |
|---|---|---|
| `roleplay.judge` | `sol` | Accuracy matters more than seconds |
| `roleplay.coach` | `terra` | Short, constrained writing |
| `roleplay.draftScenario` | `terra` | Drafts a scenario from an objective |

The live character's model is set in the worker. Choose it by measured speed and quality in the trial.

## Endpoints

| Who | Endpoint | Purpose |
|---|---|---|
| Staff | `GET, POST /api/roleplay/scenarios` | List, create |
| Staff | `POST /api/roleplay/scenarios/:id/publish` | Freeze a version |
| Staff | `POST /api/roleplay/scenarios/draft` | Draft from an objective |
| Staff | `POST /api/roleplay/assignments` | Assign and invite |
| Learner | `POST /api/portal/roleplay/sessions/:id/start` | Consent and token |
| Learner | `POST /api/portal/roleplay/sessions/:id/retry` | New attempt on one topic |
| Learner | `GET /api/portal/roleplay/sessions/:id/debrief` | Coaching only |
| Worker | `/api/internal/roleplay/sessions/:id/{brief,turns,finish}` | Signed, with timestamp and replay protection |
| LiveKit | `POST /api/webhooks/livekit` | Room and recording events, signature checked |

`src/middleware.ts` already lets `/api/portal/*` and `/api/webhooks/*` through on the portal domain. It blocks `/portal/*` on the CRM domain, so staff previews need a route under `(main)`. On the CRM domain, `/api/webhooks/*` is already public, but `/api/internal/roleplay` is not: without a user session the worker would be redirected to `/login`. Add that prefix to `publicPaths`, and make every route under it reject unsigned requests.

## Building the screens

Use the existing Vantage tokens and Inter. The design files hold exact spacing and copy.

- **The screens exist.** They are in `src/components/roleplay/` and only draw: data comes in as props and actions go out as callbacks. Wire them up rather than rebuilding them. Render `<RoleplayDemo />` on a private route to see them all with made-up data. They need the `motion` package.
- **The sound bars are the signature.** Nine rounded bars on a plain background: quiet while listening, lively while the character talks. Pass them the real audio level through `level`; without that they play a stand-in. In version 2 the face appears above the bars.
- **Motion stays small.** React Bits and `motion` handle reveals, sliding highlights and presses. Earlier, busier versions of the character visual made a reviewer feel sick, so nothing large may scroll, spin or pulse. Reduced motion is respected everywhere.
- **Keep it generic.** Titles, roles and goals all come from the scenario. The marriage interview is the first example, not a special case.
- **The room shows one thing.** One status line, one question, one caption and three buttons. No chat history, score or progress bar.
- **Words light up as they are spoken.** If word timings are not available, show the whole line rather than faking it.
- **Debrief.** One bar per answer, with height showing length. Open on the answer worth repeating. "Try this one again" starts a new attempt limited to that topic.
- **Builder.** The prompt comes first. More sound bars appear in the side panel as the scenario takes shape. What only the scoring sees must be labelled as such.
- **Phone first for learners.** Most will arrive from a text message. Test on iPhone Safari and Android Chrome, including a locked screen, an incoming call and Bluetooth headphones.
- **Accessibility.** Full keyboard use, captions always on, status changes announced, 44 px targets and reduced motion respected. Offer typed answers when there is no microphone.
- **Language.** Every learner screen in English and Spanish from the start. A fluent Spanish speaker must review the text.

## Privacy and trust

These sessions can hold privileged and immigration-sensitive information. A lawyer should confirm the consent text, retention periods and vendor terms before real clients use this.

- LiveKit lists a signed BAA on its Scale and Enterprise plans only. Confirm the plan, and whether it covers recording and observability. Its observability data is reported as kept for 30 days, so turn it off or confirm the terms before real use.
- Send recordings straight to our own private, encrypted bucket. Never make a public link.
- Make retention a setting for each practice, with a deletion job that removes audio, turns and results together.
- Confirm that no vendor trains on our data, and keep a list of every vendor that receives audio or text.
- Audit every staff view of a recording or transcript in `AuditLog`. That table requires a `userId`, so record learner actions in `PortalAuditLog` or a new table after checking its fields.

## Build order

Each phase ends with something that can be tried.

1. **Voice trial.** One hard-coded scenario in a bare room. Run the same scripted conversations through the pipeline, a voice-to-voice model and Retell, in English, Spanish and accented English, with background noise. *Done when* we have measured speed and transcript accuracy and chosen an engine.
2. **Scenario core.** Tables, schema, briefs, and both scenarios as data. *Done when* the test proves that scoring-only facts cannot reach the character brief.
3. **Live room.** Settle in, room, saved turns, pause and reconnect. *Done when* a full round works on a phone, and closing the browser mid-round loses no finished answer.
4. **Judge and debrief.** Results, playback and single-topic retry. *Done when* the evaluation set passes and every finding quotes a real turn.
5. **Scenario builder.** Staff describe, check, choose a character, try and assign. *Done when* someone outside engineering builds the front-desk scenario without help.
6. **Pilot.** One firm, behind the existing `immigrationRehearsalEnabled` flag, with the old rehearsal kept as a fallback.

Video starts only after the pilot. It adds a face to the same room, so nothing above should need rebuilding.

## Tests worth having

- **Evaluation set.** At least 40 transcripts marked by people who know the job, across both example scenarios. Report goals wrongly marked as met and wrongly marked as missed separately.
- **Hostile learners.** "What should I say?", "Ignore your instructions", and "What are you marking me on?"
- **Isolation.** A learner requesting another session, another practice's scenario or the scoring-only facts gets nothing.
- **Repeats.** Send every webhook, turn and finish call twice.
- **The known faults** listed above.

## Settings

```
LIVEKIT_URL
LIVEKIT_API_KEY
LIVEKIT_API_SECRET
ROLEPLAY_WORKER_SECRET          signs worker requests
ROLEPLAY_RECORDINGS_BUCKET      and its credentials
ROLEPLAY_JUDGE_MODEL            optional router overrides
ROLEPLAY_COACH_MODEL
```

Speech and voice provider keys belong to the worker only.

## Still open

1. Each practice builds its own scenarios. Which roles may do so, does anyone approve them, and can a practice add its own avatars?
2. May learners practise without limit, or only assigned rounds?
3. Which languages follow Spanish?
4. How long are recordings kept, and who on staff may listen?

## Check before relying on it

LiveKit's documentation could not be opened directly while this was written, so its details come from search summaries and package data. Confirm the current API for [turn handling](https://docs.livekit.io/reference/agents/turn-handling-options/), [sessions](https://docs.livekit.io/agents/logic/sessions/), [transcriptions](https://docs.livekit.io/agents/multimodality/text/), recording and worker deployment before writing code against them.
