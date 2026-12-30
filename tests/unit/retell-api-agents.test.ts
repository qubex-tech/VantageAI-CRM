import { afterEach, describe, expect, it, vi } from 'vitest'
import { RetellApiClient } from '@/lib/retell-api'

describe('RetellApiClient agent / LLM request builders', () => {
  const originalFetch = global.fetch

  afterEach(() => {
    global.fetch = originalFetch
    vi.restoreAllMocks()
  })

  function mockJsonResponse(body: unknown, status = 200) {
    global.fetch = vi.fn().mockResolvedValue({
      ok: status >= 200 && status < 300,
      status,
      statusText: status === 200 ? 'OK' : 'Error',
      text: async () => JSON.stringify(body),
      json: async () => body,
    }) as unknown as typeof fetch
  }

  it('listAgents POSTs to /v2/list-agents with query + filter body', async () => {
    mockJsonResponse({
      has_more: false,
      items: [{ agent_id: 'agent_1', agent_name: "LR '26" }],
      pagination_key: undefined,
    })

    const client = new RetellApiClient('test-key')
    const result = await client.listAgents({
      limit: 25,
      sortOrder: 'descending',
      filterCriteria: { channel: { op: 'eq', value: 'voice' } },
    })

    expect(global.fetch).toHaveBeenCalledTimes(1)
    const [url, init] = (global.fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(String(url)).toBe(
      'https://api.retellai.com/v2/list-agents?limit=25&sort_order=descending'
    )
    expect(init.method).toBe('POST')
    expect(init.headers.Authorization).toBe('Bearer test-key')
    expect(JSON.parse(init.body)).toEqual({
      filter_criteria: { channel: { op: 'eq', value: 'voice' } },
    })
    expect(result.agents[0].agent_name).toBe("LR '26")
    expect(result.hasMore).toBe(false)
  })

  it('getAgent GETs /get-agent/{id} with optional version', async () => {
    mockJsonResponse({
      agent_id: 'agent_1',
      response_engine: { type: 'retell-llm', llm_id: 'llm_1', version: 1 },
    })

    const client = new RetellApiClient('test-key')
    await client.getAgent('agent_1', 1)

    const [url, init] = (global.fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(String(url)).toBe('https://api.retellai.com/get-agent/agent_1?version=1')
    expect(init.method).toBe('GET')
  })

  it('createAgent POSTs to /create-agent', async () => {
    mockJsonResponse({ agent_id: 'agent_new' })
    const client = new RetellApiClient('test-key')
    await client.createAgent({
      voice_id: 'retell-Cimo',
      response_engine: { type: 'retell-llm', llm_id: 'llm_1' },
      agent_name: 'Test',
    })

    const [url, init] = (global.fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(String(url)).toBe('https://api.retellai.com/create-agent')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body).voice_id).toBe('retell-Cimo')
  })

  it('updateAgent PATCHes /update-agent/{id}', async () => {
    mockJsonResponse({ agent_id: 'agent_1', agent_name: 'Renamed' })
    const client = new RetellApiClient('test-key')
    await client.updateAgent('agent_1', { agent_name: 'Renamed' }, 0)

    const [url, init] = (global.fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(String(url)).toBe('https://api.retellai.com/update-agent/agent_1?version=0')
    expect(init.method).toBe('PATCH')
  })

  it('listRetellLlms GETs /v2/list-retell-llms', async () => {
    mockJsonResponse({ has_more: true, items: [{ llm_id: 'llm_1' }], pagination_key: 'next' })
    const client = new RetellApiClient('test-key')
    const result = await client.listRetellLlms({ limit: 10 })

    const [url, init] = (global.fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(String(url)).toBe('https://api.retellai.com/v2/list-retell-llms?limit=10')
    expect(init.method).toBe('GET')
    expect(result.paginationKey).toBe('next')
  })

  it('createRetellLlm / updateRetellLlm / getRetellLlm hit root paths', async () => {
    const client = new RetellApiClient('test-key')

    mockJsonResponse({ llm_id: 'llm_new' })
    await client.createRetellLlm({ general_prompt: 'x' })
    expect(String((global.fetch as any).mock.calls.at(-1)[0])).toBe(
      'https://api.retellai.com/create-retell-llm'
    )

    mockJsonResponse({ llm_id: 'llm_1', general_prompt: 'y' })
    await client.updateRetellLlm('llm_1', { general_prompt: 'y' }, 3)
    expect(String((global.fetch as any).mock.calls.at(-1)[0])).toBe(
      'https://api.retellai.com/update-retell-llm/llm_1?version=3'
    )
    expect((global.fetch as any).mock.calls.at(-1)[1].method).toBe('PATCH')

    mockJsonResponse({ llm_id: 'llm_1' })
    await client.getRetellLlm('llm_1')
    expect(String((global.fetch as any).mock.calls.at(-1)[0])).toBe(
      'https://api.retellai.com/get-retell-llm/llm_1'
    )
  })

  it('surfaces Retell error messages from JSON bodies', async () => {
    mockJsonResponse({ status: 'error', message: 'API key is missing or invalid.' }, 401)
    const client = new RetellApiClient('bad-key')
    await expect(client.listAgents()).rejects.toThrow('API key is missing or invalid.')
  })
})
