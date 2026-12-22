// The computer-use benchmark with a real model, the real helper and a real app on this
// laptop: where the time of a desktop task goes. `pnpm bench:computer` times our own
// share with a faked model; this one times the whole task, so a change can be judged by
// what the user waits for.
//
// Five fixed tasks in a small test app built here from test/live/fixtures/BenchDesk.cs
// with the compiler that is part of Windows. Each is run a few times in a fresh window of
// that app, and checked by what the app wrote. Nothing is typed into a window the user
// has open. Do not use the mouse or keyboard while it runs: that pauses a task, and the
// pause is counted.
//
//   pnpm build:helper
//   pnpm bench:computer:live
//
//   TITAN_BENCH_MODELS   OpenRouter models, comma separated (default anthropic/claude-sonnet-5.5)
//   TITAN_BENCH_RUNS     runs per task and model (default 3)
//   TITAN_BENCH_TASKS    task names, comma separated (default all)
//   TITAN_BENCH_MAX_USD  it stops before a run once this much was spent (default 2)
//   TITAN_BENCH_FRONT=1  the app is in front, as one the user is working in
//   TITAN_BENCH_LABEL    a word for the report's file name (default "baseline")
//
// The report goes to test/live/results/computer-bench-<label>-<date>.md and .json.
import { execFileSync, spawn, type ChildProcess } from 'child_process'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'

import { startEngine, type Engine } from '../../src/engine/lib/engine'
import { createBrowserHost } from '../../src/engine/lib/browser'
import { call, tempFolder } from '../helpers'

const HELPER = join(__dirname, '../../build/helper/titan-computer.exe')
const CSC = join(
  process.env.WINDIR ?? 'C:\\Windows',
  'Microsoft.NET',
  'Framework64',
  'v4.0.30319',
  'csc.exe'
)
const MODELS = (process.env.TITAN_BENCH_MODELS ?? 'anthropic/claude-sonnet-5.5')
  .split(',')
  .map((m) => m.trim())
  .filter(Boolean)
const RUNS = Math.max(1, Number(process.env.TITAN_BENCH_RUNS ?? 3) || 3)
const MAX_USD = Number(process.env.TITAN_BENCH_MAX_USD ?? 2) || 2
const FRONT = process.env.TITAN_BENCH_FRONT === '1'
const LABEL = (process.env.TITAN_BENCH_LABEL ?? 'baseline').replace(/[^a-z0-9-]/gi, '-')
const APP = 'In the desktop app Titan Bench Desk, which is open,'

interface BenchTask {
  name: string
  /** The fewest actions a person would need. */
  actions: number
  ask: string
  /** What the app wrote, or the answer, when the task was done right. */
  right(saved: string | null, answer: string): boolean
}

const TASKS: BenchTask[] = [
  {
    name: 'read',
    actions: 0,
    ask: `${APP} what does the status line at the bottom say? Answer with its words only.`,
    right: (_saved, answer) => /42 invoices/i.test(answer)
  },
  {
    name: 'fill',
    actions: 3,
    ask: `${APP} put "Ana Pop" in the Name field and "Rent is paid" in the Notes field, then press Save.`,
    right: (saved) => saved === 'save|Ana Pop||no|Rent is paid'
  },
  {
    name: 'form',
    actions: 4,
    ask: `${APP} put "Ion" in the Name field, choose March as the month, tick Paid, then press Save.`,
    right: (saved) => saved === 'save|Ion|March|yes|'
  },
  {
    name: 'dialog',
    actions: 4,
    ask: `${APP} press "New entry...", and in the window that opens put "Printer paper" as the title and "120" as the amount, then press OK.`,
    right: (saved) => saved === 'entry|Printer paper|120'
  },
  {
    name: 'list',
    actions: 2,
    ask: `${APP} select "Customer 087" in the Customers list, then press "Open customer".`,
    right: (saved) => saved === 'open|Customer 087'
  }
].filter(
  (t) => !process.env.TITAN_BENCH_TASKS || process.env.TITAN_BENCH_TASKS.split(',').includes(t.name)
)

function devKey(): string | null {
  if (process.env.OPENROUTER_API_KEY) return process.env.OPENROUTER_API_KEY
  try {
    const env = readFileSync(join(__dirname, '../../.env'), 'utf8')
    return /^OPENROUTER_API_KEY=(.+)$/m.exec(env)?.[1]?.trim() || null
  } catch {
    return null
  }
}

/** One request to the model: when it was sent, when the answer began and when it ended. */
interface ModelCall {
  sent: number
  headers: number | null
  first: number | null
  end: number | null
}

/** The real network, with a clock on each model request. Nothing of a request is kept. */
function timedFetch(calls: ModelCall[]): typeof fetch {
  return (async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (!/openrouter\.ai\/api\/v1\/chat\/completions/.test(url)) return fetch(input, init)
    const timing: ModelCall = { sent: Date.now(), headers: null, first: null, end: null }
    calls.push(timing)
    const response = await fetch(input, init)
    timing.headers = Date.now()
    if (!response.body) {
      timing.end = Date.now()
      return response
    }
    const watched = response.body.pipeThrough(
      new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, controller) {
          timing.first ??= Date.now()
          controller.enqueue(chunk)
        },
        flush() {
          timing.end = Date.now()
        }
      })
    )
    return new Response(watched, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers
    })
  }) as typeof fetch
}

const CLOCKS = [
  ['picture_ms', 'Picture age'],
  ['sending_ms', 'Sending'],
  ['first_word_ms', 'First word'],
  ['running_ms', 'Running'],
  ['app_ms', 'App'],
  ['next_picture_ms', 'Next picture']
] as const

interface Run {
  task: string
  model: string
  run: number
  right: boolean
  status: string
  note: string | null
  /** From the request to the task's end. */
  wallMs: number
  /** From the request to the first click, typing, key or scroll. */
  firstActionMs: number | null
  modelCalls: number
  /** The time spent inside model requests, summed. */
  modelMs: number
  /** How long each request took, in order. */
  modelCallMs: number[]
  /** For each request, from sending it to the answer's first piece. */
  firstPieceMs: number[]
  inputTokens: number
  cachedTokens: number
  outputTokens: number
  costUsd: number
  steps: number
  actions: number
  refusals: number
  pauses: number
  tools: string[]
  /** What the model wrote in each reply, cut short, and the calls it made: to see a wasted request. */
  replies: string[]
  clocks: Record<string, number[]>
  saved: string | null
  answer: string
}

const ACTING = /^computer_(click|type|key|scroll|drag|move|hold|release|focus)$/
const PAUSED = /paused|took over|haven.t used it|left .* alone/i

function median(values: number[]): number | null {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b)
  return v.length ? v[Math.floor(v.length / 2)] : null
}
const secs = (ms: number | null): string => (ms === null ? '-' : (ms / 1000).toFixed(1))
const whole = (n: number | null): string => (n === null ? '-' : String(Math.round(n)))

function report(runs: Run[], spent: number): string {
  const lines = [
    `# Computer use on a real desktop: ${LABEL}`,
    '',
    `${new Date().toISOString().slice(0, 10)}, ${RUNS} runs a task, the test app ${FRONT ? 'in front' : 'not in front'}, $${spent.toFixed(2)} spent. Times are the middle value of the runs, in seconds unless marked.`,
    ''
  ]
  for (const model of MODELS) {
    const mine = runs.filter((r) => r.model === model)
    if (!mine.length) continue
    lines.push(
      `## ${model}`,
      '',
      '| Task | Right | Whole task | To first action | Model requests | In model requests | Everything else | Answer starts after | Tokens in (reused) | Tokens out | Cost | Actions (fewest) | Refused | Pauses |',
      '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|'
    )
    for (const task of TASKS) {
      const r = mine.filter((x) => x.task === task.name)
      if (!r.length) continue
      const m = (pick: (x: Run) => number | null): number | null =>
        median(r.map(pick).filter((x): x is number => x !== null))
      const tokens = m((x) => x.inputTokens)
      const cached = m((x) => x.cachedTokens)
      lines.push(
        `| ${task.name} | ${r.filter((x) => x.right).length}/${r.length} | ${secs(m((x) => x.wallMs))} | ${secs(m((x) => x.firstActionMs))} | ${whole(m((x) => x.modelCalls))} | ${secs(m((x) => x.modelMs))} | ${secs(m((x) => x.wallMs - x.modelMs))} | ${secs(median(r.flatMap((x) => x.firstPieceMs)))} | ${whole(tokens)} (${tokens ? Math.round(((cached ?? 0) / tokens) * 100) : 0}%) | ${whole(m((x) => x.outputTokens))} | $${(m((x) => x.costUsd) ?? 0).toFixed(3)} | ${whole(m((x) => x.actions))} (${task.actions}) | ${whole(m((x) => x.refusals))} | ${whole(m((x) => x.pauses))} |`
      )
    }
    const timed = CLOCKS.map(([column, words]) => {
      const v = mine.flatMap((x) => x.clocks[column] ?? [])
      return { words, n: v.length, middle: median(v), most: v.length ? Math.max(...v) : null }
    })
    lines.push(
      '',
      'Each action’s six clocks, in milliseconds (the timing log):',
      '',
      '| Clock | Timed | Middle | Longest |',
      '|---|---:|---:|---:|',
      ...timed.map((t) => `| ${t.words} | ${t.n} | ${whole(t.middle)} | ${whole(t.most)} |`),
      '',
      'What each run did:',
      '',
      ...mine.map(
        (x) =>
          `- ${x.task} ${x.run}: ${x.right ? 'right' : 'WRONG'}, ${x.status}${x.note ? ` (${x.note})` : ''}, ${secs(x.wallMs)} s, ${x.modelCalls} requests (${x.modelCallMs.map((ms) => secs(ms)).join(', ')} s); ${x.tools.join(' → ') || 'no tool'}${x.right ? '' : `; the app wrote ${JSON.stringify(x.saved)}; answer ${JSON.stringify(x.answer.slice(0, 120))}`}`
      ),
      ''
    )
  }
  return lines.join('\n')
}

const key = devKey()
const can = !!key && process.platform === 'win32' && existsSync(HELPER) && existsSync(CSC)
let engine: Engine | null = null
let app: ChildProcess | null = null

afterAll(async () => {
  app?.kill()
  await engine?.close()
})

describe.skipIf(!can)('computer use on a real desktop, timed', () => {
  it(
    `runs ${TASKS.length} tasks ${RUNS} times with ${MODELS.join(', ')}`,
    async () => {
      const dataDir = tempFolder('titan117-bench-data-')
      const appDir = tempFolder('titan117-bench-desk-')
      const exe = join(appDir, 'TitanBenchDesk.exe')
      const out = join(appDir, 'result.txt')
      execFileSync(CSC, [
        '/nologo',
        '/target:winexe',
        `/out:${exe}`,
        '/reference:System.Windows.Forms.dll',
        '/reference:System.Drawing.dll',
        join(__dirname, 'fixtures', 'BenchDesk.cs')
      ])

      const calls: ModelCall[] = []
      engine = await startEngine({
        dataDir,
        appVersion: '0.0.0-bench',
        coreDirs: [dataDir],
        allowedOrigins: ['titan117://app'],
        openRouterKey: key,
        locked: false,
        fetch: timedFetch(calls),
        computerHelper: HELPER,
        browser: createBrowserHost({
          profileDir: join(dataDir, 'browser-profile'),
          headless: true
        }),
        loadLlama: async () => {
          throw new Error('No local model in the bench.')
        },
        probeLlama: async () => ({ ok: true, gpu: null, vramBytes: 0, gpuName: null })
      })
      const { runtime, store, permissions, db } = engine.parts

      const runs: Run[] = []
      let spent = 0
      const save = (): void => {
        const name = join(
          __dirname,
          'results',
          `computer-bench-${LABEL}-${new Date().toISOString().slice(0, 10)}`
        )
        writeFileSync(`${name}.md`, report(runs, spent))
        writeFileSync(`${name}.json`, JSON.stringify({ label: LABEL, front: FRONT, runs }, null, 2))
      }

      for (const model of MODELS) {
        for (const task of TASKS) {
          for (let n = 1; n <= RUNS; n++) {
            if (spent >= MAX_USD) break
            // A fresh window of the app for every run.
            rmSync(out, { force: true })
            app = spawn(exe, [out, ...(FRONT ? ['--front'] : [])], { stdio: 'ignore' })
            await new Promise((r) => setTimeout(r, 1500))
            calls.length = 0

            const start = Date.now()
            const made = await call(engine, 'POST', '/v1/tasks', {
              text: task.ask,
              model: `openrouter:${model}`,
              computer: true
            })
            expect(made.status).toBe(200)
            const taskId = made.body.task.id as string
            const end = start + 240_000
            while (runtime.isRunning(taskId) && Date.now() < end) {
              // None is expected with the app's own defaults. One that shows is answered yes.
              for (const approval of store.listApprovals({ taskId, status: 'pending' }))
                permissions.answer(approval.id, 'approve', 'window')
              await new Promise((r) => setTimeout(r, 50))
            }
            if (runtime.isRunning(taskId)) runtime.cancel(taskId)
            await runtime.settled(taskId)
            const wallMs = Date.now() - start
            await new Promise((r) => setTimeout(r, 300))

            const done = store.getTask(taskId)!
            const activity = store.listActivity(taskId)
            const answer =
              [...store.listMessages(taskId)]
                .reverse()
                .map((m) => m.message)
                .find((m) => m.role === 'assistant' && m.text)?.text ?? ''
            const saved = existsSync(out) ? readFileSync(out, 'utf8') : null
            const tokens = { in: 0, cached: 0, out: 0 }
            for (const a of activity.filter((x) => x.kind === 'model')) {
              const found = /(\d+) tokens in(?: \((\d+) reused[^)]*\))?, (\d+) out/.exec(a.summary)
              if (!found) continue
              tokens.in += Number(found[1])
              tokens.cached += Number(found[2] ?? 0)
              tokens.out += Number(found[3])
            }
            const acted = activity.filter((a) => a.kind === 'tool' && ACTING.test(a.tool ?? ''))
            const rows = db
              .prepare('select * from computer_timings where task_id = ? order by at, id')
              .all(taskId) as Record<string, unknown>[]
            const mine = calls.filter((c) => c.end !== null)
            const one: Run = {
              task: task.name,
              model,
              run: n,
              right: done.status === 'done' && task.right(saved, answer),
              status: done.status,
              note: done.note ?? null,
              wallMs,
              firstActionMs: acted.length ? acted[0].at - start : null,
              modelCalls: calls.length,
              modelMs: mine.reduce((sum, c) => sum + (c.end! - c.sent), 0),
              modelCallMs: mine.map((c) => c.end! - c.sent),
              firstPieceMs: mine.filter((c) => c.first !== null).map((c) => c.first! - c.sent),
              inputTokens: tokens.in,
              cachedTokens: tokens.cached,
              outputTokens: tokens.out,
              costUsd: done.costUsd,
              steps: done.steps,
              actions: acted.length,
              refusals: activity.filter((a) => a.kind === 'refused').length,
              pauses: activity.filter((a) => PAUSED.test(a.summary)).length,
              tools: activity
                .filter((a) => (a.kind === 'tool' || a.kind === 'refused') && a.tool)
                .map((a) => (a.kind === 'refused' ? `refused ${a.tool}` : a.tool!)),
              replies: store
                .listMessages(taskId)
                .map((m) => m.message)
                .filter((m) => m.role === 'assistant')
                .map((m) =>
                  [
                    (m.text ?? '').replace(/\s+/g, ' ').slice(0, 160),
                    ...('toolCalls' in m && m.toolCalls
                      ? [`[${m.toolCalls.map((c) => c.name).join(', ')}]`]
                      : [])
                  ]
                    .filter(Boolean)
                    .join(' ')
                ),
              clocks: Object.fromEntries(
                CLOCKS.map(([column]) => [
                  column,
                  rows.map((r) => r[column]).filter((x): x is number => typeof x === 'number')
                ])
              ),
              saved,
              answer: answer.replace(/\s+/g, ' ').slice(0, 300)
            }
            runs.push(one)
            spent += done.costUsd
            console.log(
              `${model} ${task.name} ${n}: ${one.right ? 'right' : 'WRONG'}, ${secs(wallMs)} s, ${one.modelCalls} requests, $${done.costUsd.toFixed(3)}`
            )
            save()
            app.kill()
            app = null
            await new Promise((r) => setTimeout(r, 700))
          }
        }
      }
      console.log(report(runs, spent))
      // A benchmark measures: a wrong run is in the report, and only an empty one fails.
      expect(runs.length).toBeGreaterThan(0)
    },
    60 * 60_000
  )
})
