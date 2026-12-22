/**
 * A model's context, in tokens (decisions §107.4, §109.1): one answer for the
 * chat's compaction and for the coding engine. OpenRouter's own list says it
 * for a cloud model; Claude direct and local models have a fixed size; a
 * model nobody can say anything about gets a careful one.
 */
import { ANTHROPIC_LIMIT, LOCAL_LIMIT, UNKNOWN_LIMIT } from './compact'
import type { Router } from './router'

export async function contextLimitOf(
  router: Pick<Router, 'route' | 'cloudModels'>,
  modelId: string
): Promise<number> {
  let route
  try {
    route = router.route(modelId)
  } catch {
    return UNKNOWN_LIMIT
  }
  if (route.source === 'local') return LOCAL_LIMIT
  if (route.source === 'anthropic') return ANTHROPIC_LIMIT
  if (route.source === 'openrouter') {
    const model = route.model
    const known = await Promise.resolve()
      .then(() => router.cloudModels())
      .then(
        (list) => list.find((m) => m.id === model)?.contextLength ?? 0,
        () => 0
      )
    if (known > 0) return known
  }
  return UNKNOWN_LIMIT
}
