import type { AIClientPort } from '@/application/ports/ai-client'
import { AIClient } from '@/infrastructure/ai/ai-client'
import { DeepSeekAdapter } from '@/infrastructure/ai/adapters/deepseek.adapter'

export function createCoachClient(): AIClientPort {
  const apiKey = process.env.DEEPSEEK_API_KEY
  if (!apiKey?.trim()) throw new Error('Coach provider unavailable')
  const adapter = new DeepSeekAdapter({
    apiKey,
    baseUrl: process.env.DEEPSEEK_BASE_URL,
    thinking: process.env.COACH_MODEL === 'deepseek-flash' ? false : undefined,
    defaultModel: process.env.COACH_MODEL,
  })
  return new AIClient({
    adapter,
    defaultMaxRepairAttempts: 0,
    retryPolicy: { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, jitterRatio: 0 },
  })
}
