import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createAgentWithOptionalLlm,
  getAgentWithLinkedLlm,
  isConvenienceCreateAgentBody,
  omitLlmFields,
  pickLlmFields,
  updateAgentWithOptionalLlm,
} from '@/lib/retell-agents'
import type { RetellApiClient } from '@/lib/retell-api'

describe('retell-agents field helpers', () => {
  it('picks only known LLM fields', () => {
    expect(
      pickLlmFields({
        general_prompt: 'You are helpful.',
        begin_message: 'Hello',
        voice_id: 'retell-Cimo',
        agent_name: 'Jarvis',
        extra: 1,
      })
    ).toEqual({
      general_prompt: 'You are helpful.',
      begin_message: 'Hello',
    })
  })

  it('omits LLM fields from agent payloads', () => {
    expect(
      omitLlmFields({
        general_prompt: 'prompt',
        voice_id: 'retell-Cimo',
        agent_name: 'Jarvis',
        webhook_url: 'https://example.com/hook',
      })
    ).toEqual({
      voice_id: 'retell-Cimo',
      agent_name: 'Jarvis',
      webhook_url: 'https://example.com/hook',
    })
  })

  it('detects convenience create bodies', () => {
    expect(
      isConvenienceCreateAgentBody({
        voice_id: 'retell-Cimo',
        general_prompt: 'Hi',
      })
    ).toBe(true)

    expect(
      isConvenienceCreateAgentBody({
        voice_id: 'retell-Cimo',
        response_engine: { type: 'retell-llm', llm_id: 'llm_1' },
        general_prompt: 'ignored when engine present',
      })
    ).toBe(false)

    expect(
      isConvenienceCreateAgentBody({
        voice_id: 'retell-Cimo',
        response_engine: { type: 'retell-llm', llm_id: 'llm_1' },
      })
    ).toBe(false)
  })
})

describe('createAgentWithOptionalLlm', () => {
  const createRetellLlm = vi.fn()
  const createAgent = vi.fn()

  const client = {
    createRetellLlm,
    createAgent,
  } as unknown as RetellApiClient

  beforeEach(() => {
    createRetellLlm.mockReset()
    createAgent.mockReset()
  })

  it('creates LLM then agent when response_engine is omitted', async () => {
    createRetellLlm.mockResolvedValue({ llm_id: 'llm_abc', version: 0 })
    createAgent.mockResolvedValue({
      agent_id: 'agent_1',
      voice_id: 'retell-Cimo',
      agent_name: 'LR 26',
    })

    const result = await createAgentWithOptionalLlm(client, {
      voice_id: 'retell-Cimo',
      agent_name: 'LR 26',
      general_prompt: 'You are Lonestar front desk.',
      begin_message: 'Thanks for calling Lonestar.',
    })

    expect(createRetellLlm).toHaveBeenCalledWith({
      general_prompt: 'You are Lonestar front desk.',
      begin_message: 'Thanks for calling Lonestar.',
    })
    expect(createAgent).toHaveBeenCalledWith({
      agent_name: 'LR 26',
      voice_id: 'retell-Cimo',
      response_engine: { type: 'retell-llm', llm_id: 'llm_abc', version: 0 },
    })
    expect(result.agent.agent_id).toBe('agent_1')
    expect(result.llm?.llm_id).toBe('llm_abc')
  })

  it('skips LLM create when response_engine is provided', async () => {
    createAgent.mockResolvedValue({ agent_id: 'agent_2', voice_id: 'retell-Cimo' })

    const result = await createAgentWithOptionalLlm(client, {
      voice_id: 'retell-Cimo',
      response_engine: { type: 'retell-llm', llm_id: 'llm_existing' },
      general_prompt: 'should not create llm',
    })

    expect(createRetellLlm).not.toHaveBeenCalled()
    expect(createAgent).toHaveBeenCalledWith({
      voice_id: 'retell-Cimo',
      response_engine: { type: 'retell-llm', llm_id: 'llm_existing' },
    })
    expect(result.llm).toBeNull()
  })

  it('requires voice_id', async () => {
    await expect(
      createAgentWithOptionalLlm(client, { voice_id: '  ' } as any)
    ).rejects.toThrow(/voice_id/i)
  })
})

describe('getAgentWithLinkedLlm', () => {
  it('fetches linked LLM for retell-llm engines', async () => {
    const client = {
      getAgent: vi.fn().mockResolvedValue({
        agent_id: 'agent_1',
        response_engine: { type: 'retell-llm', llm_id: 'llm_1', version: 2 },
      }),
      getRetellLlm: vi.fn().mockResolvedValue({
        llm_id: 'llm_1',
        general_prompt: 'prompt',
        version: 2,
      }),
    } as unknown as RetellApiClient

    const result = await getAgentWithLinkedLlm(client, 'agent_1')
    expect(client.getRetellLlm).toHaveBeenCalledWith('llm_1', 2)
    expect(result.llm?.general_prompt).toBe('prompt')
  })

  it('returns null llm when engine is not retell-llm', async () => {
    const client = {
      getAgent: vi.fn().mockResolvedValue({
        agent_id: 'agent_1',
        response_engine: { type: 'custom-llm' },
      }),
      getRetellLlm: vi.fn(),
    } as unknown as RetellApiClient

    const result = await getAgentWithLinkedLlm(client, 'agent_1')
    expect(client.getRetellLlm).not.toHaveBeenCalled()
    expect(result.llm).toBeNull()
  })
})

describe('updateAgentWithOptionalLlm', () => {
  it('patches agent and linked LLM', async () => {
    const client = {
      updateAgent: vi.fn().mockResolvedValue({
        agent_id: 'agent_1',
        agent_name: 'Updated',
        response_engine: { type: 'retell-llm', llm_id: 'llm_1', version: 0 },
      }),
      getAgent: vi.fn(),
      updateRetellLlm: vi.fn().mockResolvedValue({
        llm_id: 'llm_1',
        general_prompt: 'new prompt',
      }),
    } as unknown as RetellApiClient

    const result = await updateAgentWithOptionalLlm(client, 'agent_1', {
      agent: { agent_name: 'Updated' },
      llm: { general_prompt: 'new prompt' },
    })

    expect(client.updateAgent).toHaveBeenCalledWith('agent_1', { agent_name: 'Updated' }, undefined)
    expect(client.updateRetellLlm).toHaveBeenCalledWith(
      'llm_1',
      { general_prompt: 'new prompt' },
      0
    )
    expect(result.llm?.general_prompt).toBe('new prompt')
  })
})
