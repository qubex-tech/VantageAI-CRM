export type JudgeTurn = {
  index: number
  speaker: string
  text: string
  topicId: string | null
  startMs: number
  endMs: number
}

export type Finding = {
  goalId: string
  met: boolean
  turnIndex: number
  quote: string
}

export function quoteAppearsInTurn(quote: string, turnText: string): boolean {
  const needle = quote.trim().toLowerCase()
  if (!needle) return false
  return turnText.toLowerCase().includes(needle)
}

export function keepSupportedFindings(findings: Finding[], turns: JudgeTurn[]): Finding[] {
  return findings.filter((finding) => {
    const turn = turns.find((item) => item.index === finding.turnIndex)
    if (!turn) return false
    return quoteAppearsInTurn(finding.quote, turn.text)
  })
}
