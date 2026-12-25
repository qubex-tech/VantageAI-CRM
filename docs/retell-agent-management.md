# Retell Agent Management (CRM API)

Practice-scoped create / list / get / update for **Retell voice agents** and their **Retell LLM** response engines.

## Agent vs LLM

| Resource | Owns | Retell endpoints |
|----------|------|------------------|
| **Agent** | Voice, language, webhook, call settings, name | `list-agents`, `get-agent`, `create-agent`, `update-agent` |
| **Retell LLM** | `general_prompt`, `begin_message`, tools, model config | `list-retell-llms`, `get-retell-llm`, `create-retell-llm`, `update-retell-llm` |

Creating an agent usually means: **create LLM → create agent** with `response_engine: { type: 'retell-llm', llm_id }`. Changing what the agent *says* means **update the LLM**, not the agent.

## Auth

All routes require CRM auth (`requireAuth`). Practice Retell API key comes from `RetellIntegration` via `getRetellClient(practiceId)`.

- Default practice: authenticated user’s `practiceId`
- Vantage Admin: pass `?practiceId=<uuid>` to act on another practice

Lonestar practice id (reference): `8a48db6f-5e3c-461a-bdb9-7eca3d6acb75`

## CRM endpoints

### Agents

| Method | Path | Notes |
|--------|------|--------|
| `GET` | `/api/settings/retell/agents` | List agents. Query: `limit`, `paginationKey`, `sortOrder`, `channel` (`voice` recommended) |
| `POST` | `/api/settings/retell/agents` | Create. Full Retell body **or** convenience `{ voice_id, agent_name?, general_prompt?, begin_message?, … }` (creates LLM then agent when `response_engine` omitted) |
| `GET` | `/api/settings/retell/agents/[agentId]` | Returns `{ agent, llm }`. When `response_engine.type === 'retell-llm'`, also fetches the linked LLM (prompt/tools). Query: `version` |
| `PATCH` | `/api/settings/retell/agents/[agentId]` | Update agent fields; optional flat/nested LLM fields update the linked LLM. Query: `version`, `llmVersion` |

### LLMs

| Method | Path | Notes |
|--------|------|--------|
| `GET` | `/api/settings/retell/llms` | List LLMs (`GET /v2/list-retell-llms`). Query: `limit`, `paginationKey`, `sortOrder` |
| `POST` | `/api/settings/retell/llms` | Create LLM |
| `GET` | `/api/settings/retell/llms/[llmId]` | Get one LLM. Query: `version` |
| `PATCH` | `/api/settings/retell/llms/[llmId]` | Update prompt/tools/model. Query: `version` |

## Client library

`src/lib/retell-api.ts` — `RetellApiClient` methods:

- `listAgents`, `getAgent`, `createAgent`, `updateAgent`
- `listRetellLlms`, `getRetellLlm`, `createRetellLlm`, `updateRetellLlm`

Helpers in `src/lib/retell-agents.ts`:

- `createAgentWithOptionalLlm` — convenience create
- `getAgentWithLinkedLlm` — agent + linked LLM
- `updateAgentWithOptionalLlm` — agent + optional LLM patch
- `pickLlmFields` / `omitLlmFields` — split payloads

## Pull Lonestar agents (incl. LR '26)

As a Vantage Admin session:

```bash
# List voice agents for Lonestar
curl -sS -H "Cookie: <session>" \
  "https://<host>/api/settings/retell/agents?practiceId=8a48db6f-5e3c-461a-bdb9-7eca3d6acb75&channel=voice&limit=100"

# Find "LR '26" (or similar) in the list, then get agent + prompt/tools:
curl -sS -H "Cookie: <session>" \
  "https://<host>/api/settings/retell/agents/<agent_id>?practiceId=8a48db6f-5e3c-461a-bdb9-7eca3d6acb75"
```

Programmatically:

```ts
const client = await getRetellClient('8a48db6f-5e3c-461a-bdb9-7eca3d6acb75')
const { agents } = await client.listAgents({
  limit: 100,
  filterCriteria: { channel: { op: 'eq', value: 'voice' } },
})
const match = agents.find((a) => (a.agent_name ?? '').includes("LR"))
```

## Out of scope

- Settings UI redesign
- Delete agent / delete LLM
- Publish / versioning UI beyond passing `version` query params
