// The learning trial without a paid model (decisions §74). For each task, 20
// runs on changed data: "Same steps" learned from a scripted agent, and a
// recipe in the format AI writes (written by hand here, so it shows what the
// format can do, not how well a model writes it: that is live/learning.live.ts).
import { expect, it } from 'vitest'

import { copySteps } from '../src/engine/learn/from-task'
import { checkRecipe, type RecipeBody } from '../src/engine/learn/recipe'
import type { Engine } from '../src/engine/lib/engine'
import { FREE_MODEL, type Recipe } from '../src/shared/protocol'
import { tempFolder, testEngine, until } from './helpers'
import { TASKS, type TrialTask } from './learn-tasks'

const RUNS = 20

async function runOnce(
  task: TrialTask,
  body: RecipeBody,
  seed: number
): Promise<'right' | 'wrong' | 'failed'> {
  const folder = tempFolder()
  task.setup(folder, seed)
  const engine: Engine = await testEngine({ folder })
  try {
    const { runtime, store, permissions } = engine.parts
    const recipe = { id: 'r', name: task.name, takeover: 'never', ...body } as unknown as Recipe
    const { id } = runtime.runRecipe({
      recipe,
      values: task.values(seed),
      text: task.name,
      failed: (note) => ({ note }),
      finishModel: null
    })
    await until(() => {
      for (const a of store.listApprovals({ taskId: id, status: 'pending' }))
        permissions.answer(a.id, 'approve', 'window')
      return !runtime.isRunning(id) || null
    }, 30_000)
    const end = store.getTask(id)!
    expect(end.model).toBe(FREE_MODEL)
    if (end.status !== 'done') return 'failed'
    const last = store.listMessages(id).at(-1)!.message
    return task.right(folder, seed, 'text' in last ? last.text : '') ? 'right' : 'wrong'
  } finally {
    await engine.close()
  }
}

const copied = (task: TrialTask): RecipeBody | null => {
  try {
    // What each step found at seed 0, as far as copying looks at it.
    const found = task.calls.flatMap((c) =>
      Object.values(c.input).filter((v): v is string => typeof v === 'string')
    )
    return copySteps(
      task.request(0),
      task.calls.map((c, i) => ({
        call: { id: String(i), ...c },
        output: /^(?:search|list|read)/.test(c.name) ? found.join('\n') : 'ok'
      }))
    )
  } catch {
    return null
  }
}

/** Where copying the steps is honest; everywhere else it must refuse. */
const COPYABLE = ['A folder for each month', 'Run the tests and say how it went']

for (const task of TASKS) {
  it(`${task.name}: same steps`, { timeout: 120_000 }, async () => {
    const body = copied(task)
    expect(!!body).toBe(COPYABLE.includes(task.name))
    if (!body) return
    for (let seed = 1; seed <= RUNS; seed++)
      expect(await runOnce(task, body, seed), `run ${seed}`).toBe('right')
  })
  if (!task.judgement)
    it(`${task.name}: a written recipe`, { timeout: 120_000 }, async () => {
      const body = checkRecipe(task.recipe)
      for (let seed = 1; seed <= RUNS; seed++)
        expect(await runOnce(task, body, seed), `run ${seed}`).toBe('right')
    })
}
