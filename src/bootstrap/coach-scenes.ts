import { createHmac, randomBytes } from 'node:crypto'
import type { ScenePlan } from '@/domain/coach/scene-plan'
import type { ScenarioSeed } from '@/domain/coach/scenarios'

// Shared by the two route bundles in the local Node process.
const runtime = globalThis as typeof globalThis & { coachSigningKey?: Buffer; coachPlans?: Map<string, ScenePlan> }
const secret = runtime.coachSigningKey ??= randomBytes(32)

function sign(scene: ScenarioSeed) {
  return createHmac('sha256', secret).update(JSON.stringify(scene)).digest('hex')
}

const plans = runtime.coachPlans ??= new Map<string, ScenePlan>()

export function scenePlan(id: string) {
  return plans.get(id)
}

export function issueScene(scene: ScenarioSeed, plan?: ScenePlan) {
  if (plan) {
    if (plans.size >= 256) throw new Error('Scene capacity reached')
    const id = scene.id
    plans.set(id, plan)
    setTimeout(() => plans.delete(id), 30 * 60_000).unref()
  }
  const payload = { ...scene, issuedAt: Date.now() }
  Reflect.deleteProperty(payload, 'signature')
  return { ...payload, signature: sign(payload) }
}

export function verifiedScene(value: ScenarioSeed & { signature?: string; issuedAt?: number }) {
  const { signature, ...scene } = value
  return typeof scene.issuedAt === 'number' && Date.now() - scene.issuedAt < 30 * 60_000 &&
    signature === sign(scene) ? scene : undefined
}
