const INSTRUCTION =
  /\b(practi[cs]e|officer asks|ask about|stay formal|do not|don't|should|must|never)\b/i

function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function details(value: string) {
  return normalize(value)
    .split(' ')
    .filter((token) => token.length > 2 && !['the', 'and', 'was', 'were', 'says', 'practice', 'file', 'that', 'they', 'have'].includes(token))
}

/** Keep only scoring facts whose details are actually present in the author's prompt. */
export function scoringFactsFromPrompt(prompt: string, documentText = ''): string[] {
  const source = `${prompt}\n${documentText}`
  return source
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 8 && !INSTRUCTION.test(sentence) && /\b(was|were|is|are|on|in)\b/i.test(sentence))
}

export function keepPromptFacts(facts: string[], prompt: string, documentText = ''): string[] {
  const source = normalize(`${prompt}\n${documentText}`)
  return facts.filter((fact) => {
    const tokens = details(fact)
    if (tokens.length === 0) return false
    const hits = tokens.filter((token) => source.includes(token))
    return hits.length >= Math.min(2, tokens.length)
  })
}
