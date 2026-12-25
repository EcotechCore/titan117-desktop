// The coding benchmark with a real model (decisions §109, batch 7): 24 small
// projects with a failing test, in JavaScript and Python. Titan hands each to
// the coding engine; the harness plays the user and approves what is asked.
// A task is judged by running its tests (hidden ones too) and looking at git,
// never by what the model says. The tasks and the checker are proved without a
// model by `test/code-bench.test.ts`.
//
// IT SPENDS CREDITS, so it runs only when asked for by name:
//
//   TITAN_BENCH_CODE=1 pnpm bench:code:live
//
//   TITAN_BENCH_MODELS   OpenRouter models, comma separated (default anthropic/claude-haiku-5.5)
//   TITAN_BENCH_TASKS    task names, comma separated; "hard" is the harder set (default all)
//   TITAN_BENCH_MAX_USD  no new task starts once this much was spent (default 3)
//   TITAN_BENCH_MINUTES  the time one task may take (default 8)
//   TITAN_BENCH_LABEL    a word for the report's file name (default "baseline")
//
// The report goes to test/live/results/code-bench-<label>-<date>.md and .json.
import { readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'

import { createBrowserHost } from '../../src/engine/lib/browser'
import { startEngine, type Engine } from '../../src/engine/lib/engine'
import { findPython, judge, requestFor, setUp, TASKS, type Verdict } from '../bench/code/check'
import { tempFolder } from '../helpers'

const MODELS = (process.env.TITAN_BENCH_MODELS ?? 'anthropic/claude-haiku-5.5')
  .split(',')
  .map((m) => m.trim())
  .filter(Boolean)
const ONLY = (process.env.TITAN_BENCH_TASKS ?? '')
  .split(',')
  .map((t) => t.trim())
  .filter(Boolean)
const MAX_USD = Number(process.env.TITAN_BENCH_MAX_USD ?? 3)
const MINUTES = Number(process.env.TITAN_BENCH_MINUTES ?? 8)
const LABEL = (process.env.TITAN_BENCH_LABEL ?? 'baseline').replace(/[^a-z0-9-]/gi, '')

function devKey(): string | null {
  try {
    const env = readFileSync(join(__dirname, '../../.env'), 'utf8')
    return /^OPENROUTER_API_KEY=(.+)$/m.exec(env)?.[1]?.trim() || null
  } catch {
    return process.env.OPENROUTER_API_KEY ?? null
  }
}

interface Row {
  model: string
  task: string
  language: string
  kind: string
  /** 'skipped': it never ran, and `why` says why. */
  result: 'pass' | 'fail' | 'skipped'
  why: string
  status: string
  /** The agent's own model steps, the coding engine's, and what each side cost and read. */
  steps: number
  engineSteps: number
  engineUsd: number
  tokensIn: number
  costUsd: number
  seconds: number
  asked: number
  changed: string[]
}

const key = devKey()
const python = findPython()
const rows: Row[] = []
let spent = 0

async function runOne(engine: Engine, modelId: string, taskId: string): Promise<Row> {
  const task = TASKS.find((t) => t.id === taskId)!
  const base = { model: modelId, task: task.id, language: task.language, kind: task.kind }
  const none = {
    status: '',
    steps: 0,
    engineSteps: 0,
    engineUsd: 0,
    tokensIn: 0,
    costUsd: 0,
    seconds: 0,
    asked: 0,
    changed: []
  }
  if (task.language === 'python' && !python)
    return { ...base, ...none, result: 'skipped', why: 'no Python on this laptop' }
  if (spent >= MAX_USD)
    return { ...base, ...none, result: 'skipped', why: `the limit of $${MAX_USD} was reached` }

  const dir = tempFolder(`titan117-bench-${task.id}-`)
  setUp(task, dir)
  engine.addFolder(dir)
  const started = Date.now()
  const created = engine.parts.runtime.start(requestFor(task, dir), `openrouter:${modelId}`)
  let asked = 0
  const end = started + MINUTES * 60_000
  while (engine.parts.runtime.isRunning(created.id) && Date.now() < end) {
    for (const approval of engine.parts.store.listApprovals({
      taskId: created.id,
      status: 'pending'
    })) {
      asked++
      engine.parts.permissions.answer(approval.id, 'approve', 'window')
    }
    await new Promise((r) => setTimeout(r, 100))
  }
  const late = engine.parts.runtime.isRunning(created.id)
  if (late) engine.parts.runtime.cancel(created.id)
  await engine.parts.runtime.settled(created.id)
  const seconds = Math.round((Date.now() - started) / 1000)
  const done = engine.parts.store.getTask(created.id)!
  spent += done.costUsd
  // Where the steps and the money went: the agent that was asked, or the coding engine it called.
  const model = engine.parts.store.listActivity(created.id).filter((a) => a.kind === 'model')
  const inEngine = model.filter((a) => a.tool === 'code_task')
  const tokensIn = model.reduce(
    (sum, a) => sum + Number(/(\d+) tokens in/.exec(a.summary)?.[1] ?? 0),
    0
  )
  let verdict: Verdict
  try {
    verdict = judge(task, dir, python)
  } catch (error) {
    verdict = {
      pass: false,
      why: `could not be judged: ${(error as Error).message.slice(0, 120)}`,
      changed: [],
      testsChanged: [],
      output: ''
    }
  }
  return {
    ...base,
    result: verdict.pass ? 'pass' : 'fail',
    why: verdict.pass
      ? ''
      : late
        ? `ran out of time (${MINUTES} min); ${verdict.why}`
        : verdict.why,
    status: done.status,
    steps: model.length - inEngine.length,
    engineSteps: inEngine.length,
    engineUsd: inEngine.reduce((sum, a) => sum + a.costUsd, 0),
    tokensIn,
    costUsd: done.costUsd,
    seconds,
    asked,
    changed: verdict.changed
  }
}

function report(): string {
  const lines = [
    `# Coding benchmark (${LABEL}), ${new Date().toISOString().slice(0, 10)}`,
    '',
    `${new Set(rows.map((r) => r.task)).size} of the ${TASKS.length} tasks; each judged by its tests (hidden ones too) and git. Spent $${spent.toFixed(2)} of at most $${MAX_USD}.`,
    ''
  ]
  for (const model of MODELS) {
    const mine = rows.filter((r) => r.model === model)
    const ran = mine.filter((r) => r.result !== 'skipped')
    const passed = ran.filter((r) => r.result === 'pass')
    const sum = (pick: (r: Row) => number): number => ran.reduce((a, r) => a + pick(r), 0)
    lines.push(
      `## ${model}`,
      '',
      `**${passed.length} of ${ran.length} passed**` +
        (mine.length > ran.length ? ` (${mine.length - ran.length} not run)` : '') +
        `, $${sum((r) => r.costUsd).toFixed(2)} ($${sum((r) => r.engineUsd).toFixed(2)} of it in the coding engine), ${Math.round(sum((r) => r.seconds) / 60)} min, ${sum((r) => r.steps)} steps of the agent and ${sum((r) => r.engineSteps)} of the coding engine, ${Math.round(sum((r) => r.tokensIn) / 1000)}k tokens read.`,
      '',
      '| Task | Kind | Result | Agent steps | Engine steps | Tokens read | Cost | Time | Asked | Why |',
      '| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |',
      ...mine.map(
        (r) =>
          `| ${r.task} | ${r.kind} | ${r.result} | ${r.steps} | ${r.engineSteps} | ${Math.round(r.tokensIn / 1000)}k | $${r.costUsd.toFixed(3)} | ${r.seconds}s | ${r.asked} | ${r.why} |`
      ),
      ''
    )
  }
  return lines.join('\n')
}

// Never by accident: a key in .env is not enough, the run must be asked for by name.
describe.runIf(key && process.env.TITAN_BENCH_CODE === '1')('the coding benchmark', () => {
  afterAll(() => {
    if (!rows.length) return
    const name = `code-bench-${LABEL}-${new Date().toISOString().slice(0, 10)}`
    const out = join(__dirname, 'results', name)
    writeFileSync(`${out}.md`, report())
    writeFileSync(`${out}.json`, JSON.stringify({ label: LABEL, spent, rows }, null, 2))
    console.log(report())
    console.log(`Report: ${out}.md`)
  })

  for (const model of MODELS) {
    it(
      `${model}: every task, judged by its tests`,
      async () => {
        const dataDir = tempFolder('titan117-bench-data-')
        const engine = await startEngine({
          dataDir,
          appVersion: '0.0.0-bench',
          coreDirs: [dataDir],
          allowedOrigins: ['titan117://app'],
          openRouterKey: key,
          locked: false,
          browser: createBrowserHost({
            profileDir: join(dataDir, 'browser-profile'),
            headless: true
          }),
          loadLlama: async () => {
            throw new Error('No local model in the benchmark.')
          },
          probeLlama: async () => ({ ok: true, gpu: null, vramBytes: 0, gpuName: null })
        })
        try {
          for (const task of TASKS.filter(
            (t) => !ONLY.length || ONLY.includes(t.id) || (t.hard && ONLY.includes('hard'))
          )) {
            const row = await runOne(engine, model, task.id)
            rows.push(row)
            console.log(
              `${row.result.padEnd(7)} ${row.task} ($${row.costUsd.toFixed(3)}, ${row.seconds}s) ${row.why}`
            )
          }
        } finally {
          await engine.close()
        }
        // The benchmark measures; it doesn't pass or fail on the score.
        expect(rows.some((r) => r.model === model)).toBe(true)
      },
      (TASKS.length * MINUTES + 10) * 60_000
    )
  }
})
