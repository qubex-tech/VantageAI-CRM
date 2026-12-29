/**
 * Task-based model router.
 *
 * Routes each product job to a cost/quality tier, with env overrides.
 * Logs token usage and estimated cost. Never logs prompt or completion text.
 */

import OpenAI from 'openai'
import { assertLlmPhiAllowed } from './phi-compliance'

export type ModelTask =
  | 'healix.agent'
  | 'healix.title'
  | 'healix.confirm'
  | 'healix.escalate'
  | 'aria.soap'
  | 'aria.transcribe'
  | 'inbox.draft'
  | 'inbox.rewrite'
  | 'inbox.intent'
  | 'inbox.summary'
  | 'kb.faq'
  | 'kb.summary'
  | 'slotfill.classify'
  | 'previsit.generate'
  | 'previsit.ask'
  | 'roleplay.judge'
  | 'roleplay.coach'
  | 'roleplay.draftScenario'

export type ModelTier = 'luna' | 'terra' | 'sol'

const TIER_MODELS: Record<ModelTier, string> = {
  luna: 'gpt-6-luna',
  terra: 'gpt-6.1-terra',
  sol: 'gpt-6.2-sol',
}

const TASK_TIERS: Record<ModelTask, ModelTier> = {
  'healix.agent': 'terra',
  'healix.title': 'luna',
  'healix.confirm': 'luna',
  'healix.escalate': 'sol',
  'aria.soap': 'terra',
  'aria.transcribe': 'luna',
  'inbox.draft': 'luna',
  'inbox.rewrite': 'luna',
  'inbox.intent': 'luna',
  'inbox.summary': 'luna',
  'kb.faq': 'luna',
  'kb.summary': 'luna',
  'slotfill.classify': 'luna',
  'previsit.generate': 'terra',
  'previsit.ask': 'terra',
  'roleplay.judge': 'sol',
  'roleplay.coach': 'terra',
  'roleplay.draftScenario': 'terra',
}

const TASK_ENV: Record<ModelTask, string> = {
  'healix.agent': 'HEALIX_AGENT_MODEL',
  'healix.title': 'HEALIX_TITLE_MODEL',
  'healix.confirm': 'HEALIX_CONFIRM_MODEL',
  'healix.escalate': 'HEALIX_ESCALATE_MODEL',
  'aria.soap': 'ARIA_SOAP_MODEL',
  'aria.transcribe': 'OPENAI_WHISPER_MODEL',
  'inbox.draft': 'INBOX_DRAFT_MODEL',
  'inbox.rewrite': 'INBOX_REWRITE_MODEL',
  'inbox.intent': 'INBOX_INTENT_MODEL',
  'inbox.summary': 'INBOX_SUMMARY_MODEL',
  'kb.faq': 'KB_FAQ_MODEL',
  'kb.summary': 'KB_SUMMARY_MODEL',
  'slotfill.classify': 'SLOTFILL_CLASSIFY_MODEL',
  'previsit.generate': 'PREVISIT_GENERATE_MODEL',
  'previsit.ask': 'PREVISIT_ASK_MODEL',
  'roleplay.judge': 'ROLEPLAY_JUDGE_MODEL',
  'roleplay.coach': 'ROLEPLAY_COACH_MODEL',
  'roleplay.draftScenario': 'ROLEPLAY_DRAFT_MODEL',
}

/** USD per 1M tokens. Cached input uses the published cached rate when present. */
const MODEL_PRICES: Record<string, { input: number; output: number; cachedInput: number }> = {
  'gpt-6-luna': { input: 0.1, output: 0.5, cachedInput: 0.01 },
  'gpt-6.1-terra': { input: 1, output: 5, cachedInput: 0.05 },
  'gpt-6.2-sol': { input: 2, output: 10, cachedInput: 0.1 },
  'gpt-6.3-astra': { input: 8, output: 40, cachedInput: 0.4 },
  'gpt-4o-mini': { input: 0.15, output: 0.6, cachedInput: 0.075 },
}

const LEGACY_MINI = new Set(['gpt-4o-mini', 'gpt-4o-mini-2024-07-18'])

export interface ResolvedModel {
  task: ModelTask
  model: string
  tier: ModelTier
  source: 'task-env' | 'global-env' | 'default'
}

export interface TokenUsage {
  inputTokens: number
  outputTokens: number
  cachedInputTokens: number
}

export function resolveModel(task: ModelTask): ResolvedModel {
  const tier = TASK_TIERS[task]
  const taskOverride = process.env[TASK_ENV[task]]?.trim()
  if (taskOverride) {
    return { task, model: remapLegacy(taskOverride, tier), tier, source: 'task-env' }
  }

  const globalOverride = process.env.OPENAI_MODEL?.trim()
  if (globalOverride) {
    return { task, model: remapLegacy(globalOverride, tier), tier, source: 'global-env' }
  }

  return { task, model: TIER_MODELS[tier], tier, source: 'default' }
}

function remapLegacy(model: string, tier: ModelTier): string {
  if (LEGACY_MINI.has(model) && process.env.HEALIX_ALLOW_LEGACY_MODEL !== 'true') {
    return TIER_MODELS[tier]
  }
  return model
}

/** GPT-5+, GPT-6, and o-series models reject custom sampling while reasoning is on. */
export function usesReasoningDefaults(model: string): boolean {
  return /^(gpt-5|gpt-6|o1|o3|o4)/i.test(model)
}

function chatSamplingParams(model: string, temperature?: number, maxTokens?: number) {
  if (usesReasoningDefaults(model)) {
    return maxTokens != null ? { max_completion_tokens: maxTokens } : {}
  }
  return {
    ...(temperature != null ? { temperature } : {}),
    ...(maxTokens != null ? { max_tokens: maxTokens } : {}),
  }
}

export function estimateCostUsd(model: string, usage: TokenUsage): number {
  const prices = MODEL_PRICES[model] || MODEL_PRICES['gpt-6.1-terra']
  const uncached = Math.max(0, usage.inputTokens - usage.cachedInputTokens)
  return (
    (uncached * prices.input +
      usage.cachedInputTokens * prices.cachedInput +
      usage.outputTokens * prices.output) /
    1_000_000
  )
}

export function logModelUsage(params: {
  task: ModelTask
  model: string
  usage: TokenUsage
  latencyMs: number
  ok: boolean
}): void {
  const costUsd = estimateCostUsd(params.model, params.usage)
  console.info('[llm.usage]', {
    task: params.task,
    model: params.model,
    inputTokens: params.usage.inputTokens,
    outputTokens: params.usage.outputTokens,
    cachedInputTokens: params.usage.cachedInputTokens,
    costUsd: Number(costUsd.toFixed(6)),
    latencyMs: params.latencyMs,
    ok: params.ok,
  })
}

let cachedClient: OpenAI | null = null

export function getOpenAIClient(): OpenAI {
  if (!cachedClient) {
    cachedClient = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  }
  return cachedClient
}

function usageFromCompletion(completion: {
  usage?: {
    prompt_tokens?: number
    completion_tokens?: number
    prompt_tokens_details?: { cached_tokens?: number }
  } | null
}): TokenUsage {
  return {
    inputTokens: completion.usage?.prompt_tokens ?? 0,
    outputTokens: completion.usage?.completion_tokens ?? 0,
    cachedInputTokens: completion.usage?.prompt_tokens_details?.cached_tokens ?? 0,
  }
}

export async function completeChat(params: {
  task: ModelTask
  messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[]
  temperature?: number
  maxTokens?: number
  responseFormat?: { type: 'json_object' }
  tools?: OpenAI.Chat.Completions.ChatCompletionTool[]
  toolChoice?: OpenAI.Chat.Completions.ChatCompletionToolChoiceOption
  stream?: false
}): Promise<OpenAI.Chat.Completions.ChatCompletion> {
  assertLlmPhiAllowed()
  const resolved = resolveModel(params.task)
  const started = Date.now()
  try {
    const completion = await getOpenAIClient().chat.completions.create({
      model: resolved.model,
      messages: params.messages,
      ...chatSamplingParams(resolved.model, params.temperature, params.maxTokens),
      response_format: params.responseFormat,
      tools: params.tools,
      tool_choice: params.toolChoice,
      stream: false,
    })
    logModelUsage({
      task: params.task,
      model: resolved.model,
      usage: usageFromCompletion(completion),
      latencyMs: Date.now() - started,
      ok: true,
    })
    return completion
  } catch (error) {
    logModelUsage({
      task: params.task,
      model: resolved.model,
      usage: { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 },
      latencyMs: Date.now() - started,
      ok: false,
    })
    throw error
  }
}

export async function streamChat(params: {
  task: ModelTask
  messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[]
  temperature?: number
  tools?: OpenAI.Chat.Completions.ChatCompletionTool[]
  toolChoice?: OpenAI.Chat.Completions.ChatCompletionToolChoiceOption
}): Promise<AsyncIterable<OpenAI.Chat.Completions.ChatCompletionChunk>> {
  assertLlmPhiAllowed()
  const resolved = resolveModel(params.task)
  const started = Date.now()
  try {
    const stream = await getOpenAIClient().chat.completions.create({
      model: resolved.model,
      messages: params.messages,
      ...chatSamplingParams(resolved.model, params.temperature),
      tools: params.tools,
      tool_choice: params.toolChoice,
      stream: true,
      stream_options: { include_usage: true },
    })
    return wrapStreamWithUsageLog(stream, params.task, resolved.model, started)
  } catch (error) {
    logModelUsage({
      task: params.task,
      model: resolved.model,
      usage: { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 },
      latencyMs: Date.now() - started,
      ok: false,
    })
    throw error
  }
}

async function* wrapStreamWithUsageLog(
  stream: AsyncIterable<OpenAI.Chat.Completions.ChatCompletionChunk>,
  task: ModelTask,
  model: string,
  started: number
): AsyncIterable<OpenAI.Chat.Completions.ChatCompletionChunk> {
  let usage: TokenUsage = { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 }
  let ok = true
  try {
    for await (const chunk of stream) {
      if (chunk.usage) {
        usage = usageFromCompletion({ usage: chunk.usage })
      }
      yield chunk
    }
  } catch (error) {
    ok = false
    throw error
  } finally {
    logModelUsage({
      task,
      model,
      usage,
      latencyMs: Date.now() - started,
      ok,
    })
  }
}

export interface ResponsesTurnResult {
  text: string
  toolCalls: Array<{ id: string; name: string; arguments: string }>
  outputItems: OpenAI.Responses.ResponseOutputItem[]
  aborted: boolean
}

export async function streamResponsesTurn(params: {
  task: ModelTask
  instructions: string
  input: OpenAI.Responses.ResponseInputItem[]
  tools: OpenAI.Responses.FunctionTool[]
  abortSignal?: AbortSignal
  onTextDelta?: (delta: string) => void
}): Promise<ResponsesTurnResult> {
  assertLlmPhiAllowed()
  const resolved = resolveModel(params.task)
  const started = Date.now()
  let usage: TokenUsage = { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 }
  let ok = false
  try {
    const stream = await getOpenAIClient().responses.create({
      model: resolved.model,
      instructions: params.instructions,
      input: params.input,
      tools: params.tools,
      tool_choice: 'auto',
      stream: true,
      store: false,
      include: ['reasoning.encrypted_content'],
    })

    let text = ''
    let outputItems: OpenAI.Responses.ResponseOutputItem[] = []
    for await (const event of stream) {
      if (params.abortSignal?.aborted) {
        return { text, toolCalls: [], outputItems, aborted: true }
      }
      if (event.type === 'response.output_text.delta' && event.delta) {
        text += event.delta
        params.onTextDelta?.(event.delta)
      }
      if (event.type === 'response.completed' || event.type === 'response.incomplete') {
        outputItems = event.response.output ?? []
        if (event.response.usage) {
          usage = {
            inputTokens: event.response.usage.input_tokens ?? 0,
            outputTokens: event.response.usage.output_tokens ?? 0,
            cachedInputTokens: event.response.usage.input_tokens_details?.cached_tokens ?? 0,
          }
        }
        if (!text && event.response.output_text) {
          text = event.response.output_text
        }
      }
      if (event.type === 'response.failed') {
        throw new Error(event.response.error?.message || 'The model failed to complete this turn.')
      }
      if (event.type === 'error') {
        throw new Error(event.message || 'The model stream failed.')
      }
    }

    const toolCalls = outputItems.flatMap((item) => {
      if (item.type !== 'function_call' || !item.call_id || !item.name) return []
      return [{ id: item.call_id, name: item.name, arguments: item.arguments || '{}' }]
    })
    ok = true
    return { text, toolCalls, outputItems, aborted: false }
  } catch (error) {
    ok = false
    throw error
  } finally {
    logModelUsage({
      task: params.task,
      model: resolved.model,
      usage,
      latencyMs: Date.now() - started,
      ok,
    })
  }
}

export function shouldEscalateHealixTurn(userMessage: string, toolErrorCount: number): boolean {
  if (toolErrorCount >= 2) return true
  const text = userMessage.toLowerCase()
  return (
    /\b(plan|compare|across|every patient|all appointments|worklist)\b/.test(text) &&
    text.length > 40
  )
}
