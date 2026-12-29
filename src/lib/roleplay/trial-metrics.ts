export type TrialTurnMetric = {
  sttMs: number | null
  llmTtftMs: number | null
  ttsTtfbMs: number | null
  replyMs: number | null
}

export function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))
  return sorted[index] ?? null
}

export function summarizeReplyTimes(replyMs: number[]) {
  return {
    count: replyMs.length,
    typicalMs: percentile(replyMs, 50),
    slowestFivePercentMs: percentile(replyMs, 95),
  }
}

/** Word error rate. 0 means the transcript matches the reference. */
export function wordErrorRate(reference: string, hypothesis: string): number {
  const ref = tokenize(reference)
  const hyp = tokenize(hypothesis)
  if (ref.length === 0) return hyp.length === 0 ? 0 : 1

  const rows = ref.length + 1
  const cols = hyp.length + 1
  const dist = Array.from({ length: rows }, () => Array<number>(cols).fill(0))
  for (let i = 0; i < rows; i++) dist[i]![0] = i
  for (let j = 0; j < cols; j++) dist[0]![j] = j

  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = ref[i - 1] === hyp[j - 1] ? 0 : 1
      dist[i]![j] = Math.min(
        dist[i - 1]![j]! + 1,
        dist[i]![j - 1]! + 1,
        dist[i - 1]![j - 1]! + cost
      )
    }
  }

  return dist[ref.length]![hyp.length]! / ref.length
}

function tokenize(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
}

export const TRIAL_SCRIPTED_CASES = [
  {
    id: 'en-wedding',
    language: 'en' as const,
    accent: 'general American',
    reference: 'We got married on July fourteenth, twenty twenty-one, at the courthouse.',
  },
  {
    id: 'es-wedding',
    language: 'es' as const,
    accent: 'neutral Latin American Spanish',
    reference: 'Nos casamos el catorce de julio de dos mil veintiuno en el juzgado.',
  },
  {
    id: 'en-accented-remember',
    language: 'en' as const,
    accent: 'accented English',
    reference: "I don't remember the exact date.",
  },
]
