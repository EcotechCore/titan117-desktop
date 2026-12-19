// Decision §101 on this laptop, with a real model, the real helper and a real app: a task
// done once with AI in a desktop app is recorded, learned by itself as a draft, and run
// again with no AI on another value, with the saving counted.
//
// The app is a small test app built here from test/live/fixtures/TestNotes.cs with the
// compiler that is part of Windows (two fields, Save, Delete note): Save writes what the
// fields hold to a file, which is how the result is checked. It opens that app's window,
// uses it, and closes it. Nothing is typed into a window the user has open.
//
//   pnpm build:helper
//   pnpm eval:learn-computer                 (Claude Sonnet 5.5 through OpenRouter)
import { execFileSync, spawn, type ChildProcess } from 'child_process'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'

import { startEngine, type Engine } from '../../src/engine/lib/engine'
import { createBrowserHost } from '../../src/engine/lib/browser'
import type { Recipe, Savings, TaskLearning } from '../../src/shared/protocol'
import { call, tempFolder } from '../helpers'

const MODEL = `openrouter:${process.env.TITAN_EVAL_MODEL ?? 'anthropic/claude-sonnet-5.5'}`
const HELPER = join(__dirname, '../../build/helper/titan-computer.exe')
const CSC = join(
  process.env.WINDIR ?? 'C:\\Windows',
  'Microsoft.NET',
  'Framework64',
  'v4.0.30319',
  'csc.exe'
)
const ASK =
  'In the desktop app Titan Test Notes, which is open, put "March" in the Month field and "Rent is paid" in the Text field, then press Save.'

function devKey(): string | null {
  if (process.env.OPENROUTER_API_KEY) return process.env.OPENROUTER_API_KEY
  try {
    const env = readFileSync(join(__dirname, '../../.env'), 'utf8')
    return /^OPENROUTER_API_KEY=(.+)$/m.exec(env)?.[1]?.trim() || null
  } catch {
    return null
  }
}

const key = devKey()
const can = !!key && process.platform === 'win32' && existsSync(HELPER) && existsSync(CSC)
let engine: Engine | null = null
let app: ChildProcess | null = null

afterAll(async () => {
  app?.kill()
  await engine?.close()
})

describe.skipIf(!can)(`a desktop task learned from ${MODEL}`, () => {
  it('is done once with AI, learned as a draft, and replayed with no AI on another month', async () => {
    const dataDir = tempFolder('titan117-learn-data-')
    const appDir = tempFolder('titan117-test-notes-')
    const exe = join(appDir, 'TitanTestNotes.exe')
    const out = join(appDir, 'saved.txt')
    execFileSync(CSC, [
      '/nologo',
      '/target:winexe',
      `/out:${exe}`,
      '/reference:System.Windows.Forms.dll',
      '/reference:System.Drawing.dll',
      join(__dirname, 'fixtures', 'TestNotes.cs')
    ])
    app = spawn(exe, [out], { stdio: 'ignore' })
    await new Promise((r) => setTimeout(r, 1500))

    engine = await startEngine({
      dataDir,
      appVersion: '0.0.0-eval',
      coreDirs: [dataDir],
      allowedOrigins: ['titan117://app'],
      openRouterKey: key,
      locked: false,
      computerHelper: HELPER,
      browser: createBrowserHost({ profileDir: join(dataDir, 'browser-profile'), headless: true }),
      loadLlama: async () => {
        throw new Error('No local model in the eval.')
      },
      probeLlama: async () => ({ ok: true, gpu: null, vramBytes: 0, gpuName: null })
    })
    const { runtime, store, permissions } = engine.parts
    /** Runs to the end; every card is written down and answered yes. */
    const settle = async (taskId: string): Promise<string[]> => {
      const cards: string[] = []
      const end = Date.now() + 240_000
      while (runtime.isRunning(taskId) && Date.now() < end) {
        for (const approval of store.listApprovals({ taskId, status: 'pending' })) {
          cards.push(approval.summary.replace(/\s+/g, ' ').slice(0, 160))
          permissions.answer(approval.id, 'approve', 'window')
        }
        await new Promise((r) => setTimeout(r, 100))
      }
      if (runtime.isRunning(taskId)) runtime.cancel(taskId)
      await runtime.settled(taskId)
      await new Promise((r) => setTimeout(r, 300))
      return cards
    }
    const saved = (): string | null => (existsSync(out) ? readFileSync(out, 'utf8') : null)

    // Once, with AI.
    const made = await call(engine, 'POST', '/v1/tasks', {
      text: ASK,
      model: MODEL,
      computer: true
    })
    expect(made.status).toBe(200)
    const taskId = made.body.task.id as string
    const firstCards = await settle(taskId)
    const first = store.getTask(taskId)!
    const activity = store.listActivity(taskId)
    const learning = (await call(engine, 'GET', `/v1/recipes/${taskId}/task`)).body as TaskLearning
    const record = engine.parts.db
      .prepare('select steps_json, ms, cost_usd, reason from step_records where task_id = ?')
      .get(taskId) as
      { steps_json: string; ms: number; cost_usd: number; reason: string | null } | undefined
    const lines = [
      `Ask: ${ASK}`,
      `Model: ${MODEL}`,
      '',
      '## Once, with AI',
      `Status: ${first.status}${first.note ? ` (${first.note})` : ''}, ${first.steps} steps, $${first.costUsd.toFixed(3)}, ${Math.round((record?.ms ?? 0) / 1000)} s`,
      `Cards: ${firstCards.length ? firstCards.join(' | ') : 'none'}`,
      `The app saved: ${saved()}`,
      'Activity:',
      ...activity.map(
        (a) =>
          `- ${a.kind}${a.tool ? ` ${a.tool}` : ''}: ${a.summary.replace(/\s+/g, ' ').slice(0, 160)}`
      ),
      '',
      '## Learned',
      `Line under the task: ${learning.line}`,
      ...(learning.learned
        ? [
            `Learned task: "${learning.learned.name}", ${learning.learned.state}, inputs ${JSON.stringify(learning.learned.inputs)}`,
            ...learning.learned.stepsText.map((s, i) => `${i + 1}. ${s}`)
          ]
        : [`Not learned. Record's reason: ${record?.reason}`, `Steps: ${record?.steps_json}`])
    ]
    const report = (): void => {
      console.log(lines.join('\n'))
      if (process.env.TITAN_EVAL_REPORT)
        writeFileSync(process.env.TITAN_EVAL_REPORT, lines.join('\n'))
    }
    report()
    expect(first.status).toBe('done')
    expect(saved()).toBe('March|Rent is paid')
    expect(learning.learned).toMatchObject({ way: 'recording', state: 'draft' })
    const recipe = learning.learned as Recipe

    // Again, with no AI, on another month.
    const month = recipe.inputs.find((i) => i.default === 'March')
    expect(month, 'the month is a variable').toBeTruthy()
    const ran = await call(engine, 'POST', `/v1/recipes/${recipe.id}/run`, {
      values: { [month!.name]: 'April' }
    })
    const runId = ran.body.task.id as string
    const runCards = await settle(runId)
    const run = store.getTask(runId)!
    const after = (await call(engine, 'GET', `/v1/recipes/${runId}/task`)).body as TaskLearning
    await call(engine, 'POST', `/v1/recipes/${runId}/verdict`, { right: true })
    const all = (await call(engine, 'GET', '/v1/recipes')).body as {
      recipes: Recipe[]
      savings: Savings
    }
    lines.push(
      '',
      '## Again, with no AI, on April',
      `Status: ${run.status}${run.note ? ` (${run.note})` : ''}, model ${run.model}, $${run.costUsd.toFixed(3)}, ${Math.round((after.run?.ms ?? 0) / 1000)} s`,
      `Cards: ${runCards.length ? runCards.join(' | ') : 'none'}`,
      `The app saved: ${saved()}`,
      `Line under the task: ${after.line}`,
      `After "Right": ${all.recipes[0].state}`,
      `Saving: ${JSON.stringify(all.savings.recipes[0])}`,
      `The Learning screen's line: ${all.savings.line}`
    )
    report()
    expect(run).toMatchObject({ status: 'done', model: 'none', costUsd: 0 })
    expect(saved()).toBe('April|Rent is paid')
    expect(all.recipes[0].state).toBe('ready')
    expect(all.savings.recipes[0]).toMatchObject({ runs: 1, right: 1 })
    expect(all.savings.recipes[0].savedUsd).toBeCloseTo(first.costUsd)
  })
})
