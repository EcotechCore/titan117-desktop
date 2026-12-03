// The learning trial with real models (decisions §74). It costs money: run it
// only with the owner's OK. Each task is done once by AI, learned in each way,
// and run again on changed data; what counts is what is on disk.
//
//   pnpm eval:learning
//   LEARN_MODEL=anthropic/claude-opus-5.5 LEARN_SMALL=... LEARN_RUNS=20 pnpm eval:learning
import { afterAll, describe, expect, it } from 'vitest'
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'

import { startEngine, type Engine } from '../../src/engine/lib/engine'
import type { RecipeWay } from '../../src/shared/protocol'
import { tempFolder } from '../helpers'
import { TASKS } from '../learn-tasks'

const MODEL = `openrouter:${process.env.LEARN_MODEL ?? 'anthropic/claude-opus-5.5'}`
const SMALL = `openrouter:${process.env.LEARN_SMALL ?? 'anthropic/claude-haiku-5.5'}`
const RUNS = Number(process.env.LEARN_RUNS ?? 5)
/** Stops the whole trial, in US dollars. */
const MAX_USD = Number(process.env.LEARN_MAX_USD ?? 5)

function devKey(): string | null {
  try {
    const env = readFileSync(join(__dirname, '../../.env'), 'utf8')
    return /^OPENROUTER_API_KEY=(.+)$/m.exec(env)?.[1]?.trim() || null
  } catch {
    return process.env.OPENROUTER_API_KEY ?? null
  }
}
const key = devKey()
let spent = 0
const rows: string[] = []

async function make(folder: string): Promise<Engine> {
  const engine = await startEngine({
    dataDir: null,
    appVersion: '0.0.0-trial',
    coreDirs: [],
    allowedOrigins: ['titan117://app'],
    openRouterKey: key!,
    locked: false
  })
  engine.addFolder(folder)
  return engine
}

/** Approve everything, as a user who wants the task done. */
async function finish(engine: Engine, id: string): Promise<void> {
  const end = Date.now() + 240_000
  const { runtime, store, permissions } = engine.parts
  while (runtime.isRunning(id) && Date.now() < end) {
    for (const a of store.listApprovals({ taskId: id, status: 'pending' }))
      permissions.answer(a.id, 'approve', 'window')
    await new Promise((r) => setTimeout(r, 100))
  }
  if (runtime.isRunning(id)) runtime.cancel(id)
  await runtime.settled(id)
}
function ended(engine: Engine, id: string): { answer: string; cost: number; done: boolean } {
  const task = engine.parts.store.getTask(id)!
  const last = engine.parts.store.listMessages(id).at(-1)!.message
  spent += task.costUsd
  return {
    answer: 'text' in last ? last.text : '',
    cost: task.costUsd,
    done: task.status === 'done'
  }
}

describe.skipIf(!key)('the learning trial', () => {
  afterAll(() => {
    const dir = join(__dirname, 'results')
    mkdirSync(dir, { recursive: true })
    const head = [
      `# Learning trial, ${new Date().toISOString()}`,
      `AI: ${MODEL}, smaller: ${SMALL}, ${RUNS} runs each, $${spent.toFixed(4)} in all`,
      '',
      '| Task | Way | Right | Wrong | Failed | Cost per run | To learn |',
      '|---|---|---|---|---|---|---|'
    ]
    writeFileSync(join(dir, 'learning.md'), [...head, ...rows, ''].join('\n'))
  })

  for (const task of TASKS)
    it(task.name, { timeout: 3_600_000 }, async () => {
      if (spent >= MAX_USD) throw new Error(`Stopped at $${MAX_USD}.`)
      const folder = tempFolder()
      task.setup(folder, 0)
      const engine = await make(folder)
      const first = engine.parts.runtime.start(task.request(0), MODEL)
      await finish(engine, first.id)
      const byAi = ended(engine, first.id)
      const ok = byAi.done && task.right(folder, 0, byAi.answer)
      rows.push(
        `| ${task.name} | AI | ${ok ? 1 : 0} | ${ok ? 0 : 1} | 0 | $${byAi.cost.toFixed(4)} | |`
      )
      try {
        if (!byAi.done) return
        for (const way of ['steps', 'ai', 'small'] as RecipeWay[]) {
          if (spent >= MAX_USD) break
          let recipe
          try {
            recipe = await engine.parts.learn.learn({
              taskId: first.id,
              way,
              model: way === 'small' ? SMALL : MODEL
            })
          } catch (error) {
            rows.push(
              `| ${task.name} | ${way} | | | not learned: ${(error as Error).message} | | |`
            )
            continue
          }
          spent += recipe.learnCostUsd
          const n = { right: 0, wrong: 0, failed: 0, cost: 0 }
          for (let seed = 1; seed <= RUNS && spent < MAX_USD; seed++) {
            const at = tempFolder()
            task.setup(at, seed)
            const one = await make(at)
            // The user fills in what changed: each input whose default the request named.
            const before = task.request(0)
            const words = Object.values(task.values(0))
            const now = Object.values(task.values(seed))
            const values: Record<string, string> = {}
            for (const i of recipe.inputs) {
              const k = words.findIndex((w) => w === i.default)
              const part = words.findIndex((w) => w.includes(i.default) || i.default.includes(w))
              if (k >= 0) values[i.name] = now[k]
              else if (part >= 0 && before.includes(i.default))
                values[i.name] = i.default.replace(/2026-01/g, now[part].slice(-7))
            }
            const run = one.parts.runtime.runRecipe({
              recipe:
                way === 'small'
                  ? {
                      ...recipe,
                      finish: { ...recipe.finish!, instruction: task.request(seed) }
                    }
                  : recipe,
              values,
              text: task.name,
              failed: (note) => ({ note }),
              finishModel: recipe.finish ? (recipe.finish.model ?? SMALL) : null
            })
            await finish(one, run.id)
            const r = ended(one, run.id)
            n.cost += r.cost
            n[!r.done ? 'failed' : task.right(at, seed, r.answer) ? 'right' : 'wrong']++
            await one.close()
          }
          const ran = n.right + n.wrong + n.failed
          rows.push(
            `| ${task.name} | ${way} | ${n.right} | ${n.wrong} | ${n.failed} | $${(n.cost / Math.max(1, ran)).toFixed(4)} | $${recipe.learnCostUsd.toFixed(4)} |`
          )
        }
      } finally {
        await engine.close()
      }
      expect(byAi.done).toBe(true)
    })
})
