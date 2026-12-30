import { describe, expect, it } from 'vitest'
import { keepPromptFacts, scoringFactsFromPrompt } from '../prompt-facts'

const prompt =
  'Practise a marriage-based adjustment interview. The officer asks about identity, how the couple met, the wedding, home life, work and money. The wedding was on November 11 2016.'

describe('prompt scoring facts', () => {
  it('keeps the wedding date from the prompt and drops sample file facts', () => {
    const facts = scoringFactsFromPrompt(prompt)
    expect(facts.some((fact) => /November 11 2016/i.test(fact))).toBe(true)
    expect(facts.join(' ')).not.toMatch(/July 14, 2021|front door is blue|joint bank/i)
  })

  it('drops model facts that the prompt never stated', () => {
    const kept = keepPromptFacts(
      [
        'The practice file says the wedding was on July 14, 2021, at the courthouse.',
        'The wedding was on November 11 2016.',
        'The practice file says the front door is blue.',
      ],
      prompt
    )
    expect(kept).toEqual(['The wedding was on November 11 2016.'])
  })
})
