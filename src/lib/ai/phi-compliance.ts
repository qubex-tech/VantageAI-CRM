/**
 * PHI / BAA gate for LLM calls.
 *
 * Healix, Aria, and inbox AI send practice data to the model provider.
 * Production must confirm a signed BAA and retention controls before PHI
 * is included in prompts. This module never logs prompt or completion text.
 */

export interface LlmComplianceStatus {
  apiKeyConfigured: boolean
  baaConfirmed: boolean
  retentionMode: string | null
  requireBaa: boolean
  allowed: boolean
  reason: string | null
}

function envFlag(name: string): boolean {
  const value = process.env[name]?.trim().toLowerCase()
  return value === '1' || value === 'true' || value === 'yes'
}

export function getLlmComplianceStatus(): LlmComplianceStatus {
  const apiKeyConfigured = Boolean(process.env.OPENAI_API_KEY?.trim())
  const baaConfirmed = envFlag('OPENAI_BAA_CONFIRMED')
  const retentionMode = process.env.OPENAI_DATA_RETENTION?.trim() || null
  // Production should set HEALIX_REQUIRE_BAA=true once the OpenAI BAA is signed.
  // Until then we warn rather than taking Healix offline on deploy.
  const requireBaa = envFlag('HEALIX_REQUIRE_BAA')
  if (process.env.NODE_ENV === 'production' && !baaConfirmed) {
    console.warn(
      '[llm.compliance] OPENAI_BAA_CONFIRMED is not true. Confirm the BAA and retention mode before sending PHI to the model provider.'
    )
  }

  if (!apiKeyConfigured) {
    return {
      apiKeyConfigured,
      baaConfirmed,
      retentionMode,
      requireBaa,
      allowed: false,
      reason: 'OpenAI API key not configured. Please add OPENAI_API_KEY to .env',
    }
  }

  if (requireBaa && !baaConfirmed) {
    return {
      apiKeyConfigured,
      baaConfirmed,
      retentionMode,
      requireBaa,
      allowed: false,
      reason:
        'OpenAI BAA is not confirmed. Set OPENAI_BAA_CONFIRMED=true after a signed BAA and retention controls are in place.',
    }
  }

  if (requireBaa && !retentionMode) {
    return {
      apiKeyConfigured,
      baaConfirmed,
      retentionMode,
      requireBaa,
      allowed: false,
      reason:
        'OpenAI data retention mode is not set. Set OPENAI_DATA_RETENTION to the contracted mode (for example modified_retention or zero_retention).',
    }
  }

  return {
    apiKeyConfigured,
    baaConfirmed,
    retentionMode,
    requireBaa,
    allowed: true,
    reason: null,
  }
}

export function assertLlmPhiAllowed(): void {
  const status = getLlmComplianceStatus()
  if (!status.allowed) {
    throw new Error(status.reason || 'LLM PHI use is not allowed')
  }
}
