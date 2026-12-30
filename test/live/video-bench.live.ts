// The video benchmark (decisions §111.13, batch 6): the Video maker does four
// jobs from sites served on this laptop, in the laptop's own Edge or Chrome and
// with its own voice. The harness plays the user and approves what is asked. A
// run is judged by its files, its saved video and what was asked
// (test/bench/video/runs.ts), never by what the model says; still frames are
// kept for scoring the nine areas by eye.
//
//   pnpm bench:video                       the dry run: a scripted agent, no model, free
//   TITAN_BENCH_VIDEO=1 pnpm bench:video   A REAL MODEL: IT SPENDS CREDITS
//
//   TITAN_BENCH_MODELS    OpenRouter models, comma separated (default openai/gpt-6-luna and
//                         anthropic/claude-opus-5.5: the bar is a cheap model, decisions §117.1)
//   TITAN_BENCH_RUNS      run names, comma separated (default all four)
//   TITAN_BENCH_MAX_USD   no new run starts once this much was spent (default 2)
//   TITAN_BENCH_RUN_USD   the most one run may spend; the engine stops it there (default 0.5)
//   TITAN_BENCH_STEPS     the most model steps one run may take (default 40)
//   TITAN_BENCH_MINUTES   the time one run may take (default 12)
//   TITAN_BENCH_LABEL     a word for the report's name (default "dry" or "live")
//
// The report goes to test/live/results/video-bench-<label>-<date>.md and .json,
// the videos and frames to test/live/results/video/bench-<label>/.
import { createServer, type Server } from 'http'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'fs'
import type { AddressInfo } from 'net'
import { join } from 'path'
import { pathToFileURL } from 'url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { findBrowserChannel } from '../../src/engine/lib/browser'
import { startEngine, type Engine } from '../../src/engine/lib/engine'
import { launchLocalBrowser } from '../../src/engine/lib/marketing/brand'
import { ALL_PROTECTIONS } from '../../src/shared/protections'
import type { VideoFix } from '../../src/shared/video'
import {
  BAKERY_SITE,
  RUNS,
  DRY_ONLY,
  TITAN_SITE,
  judge,
  judgeSentBack,
  spoil,
  type BenchRun,
  type Finding,
  type RunFacts
} from '../bench/video/runs'
import { call, FAKE_KEY, scripted, tempFolder, type ScriptedTurn } from '../helpers'

const LIVE = process.env.TITAN_BENCH_VIDEO === '1'
const MODELS = LIVE
  ? (process.env.TITAN_BENCH_MODELS ?? 'openai/gpt-6-luna,anthropic/claude-opus-5.5')
      .split(',')
      .map((m) => m.trim())
      .filter(Boolean)
  : ['test/model']
const ONLY = (process.env.TITAN_BENCH_RUNS ?? '')
  .split(',')
  .map((t) => t.trim())
  .filter(Boolean)
const MAX_USD = Number(process.env.TITAN_BENCH_MAX_USD ?? 2)
const RUN_USD = Number(process.env.TITAN_BENCH_RUN_USD ?? 0.5)
const STEPS = Number(process.env.TITAN_BENCH_STEPS ?? 40)
const MINUTES = Number(process.env.TITAN_BENCH_MINUTES ?? 12)
const LABEL = (process.env.TITAN_BENCH_LABEL ?? (LIVE ? 'live' : 'dry')).replace(/[^a-z0-9-]/gi, '')
const DAY = new Date().toISOString().slice(0, 10)
const OUT = join(__dirname, 'results', 'video', `bench-${LABEL}`)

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
  run: string
  title: string
  /** 'skipped': it never ran, and `why` says why. */
  result: 'pass' | 'fail' | 'skipped'
  why: string
  findings: Finding[]
  status: string
  steps: number
  tokensIn: number
  costUsd: number
  seconds: number
  asked: string[]
  tools: string[]
  videos: { name: string; seconds: number; width: number; height: number; mb: number }[]
  /** What each failed tool call answered. */
  errors: string[]
  /** What the build answered each time it sent the video back (in the JSON, for reading a run). */
  sentBack?: string[]
  /** How many characters the tools answered in all: what the model reads again at every later step. */
  resultChars?: number
  said: string
}

const channel = findBrowserChannel()
const key = LIVE ? devKey() : FAKE_KEY
const rows: Row[] = []
let spent = 0

function serve(pages: Record<string, string>): Promise<{ server: Server; base: string }> {
  const server = createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://x').pathname
    const page = pages[path.length > 1 ? path.replace(/\/$/, '') : path]
    if (path === '/robots.txt') return void res.end('User-agent: *\nAllow: /\n')
    res.writeHead(page ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' })
    res.end(page ?? '<h1>Not found</h1>')
  })
  return new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () =>
      resolve({ server, base: `http://127.0.0.1:${(server.address() as AddressInfo).port}/` })
    )
  )
}

function mp4s(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.mp4'))
    .map((e) => join(e.parentPath, e.name))
}

/** Each video's length and size, read by playing it in the laptop's browser; five still frames are kept. */
async function look(files: string[], into: string): Promise<Row['videos']> {
  if (!files.length) return []
  mkdirSync(into, { recursive: true })
  const browser = await launchLocalBrowser()
  const out: Row['videos'] = []
  try {
    for (const file of files) {
      const name = file.split(/[\\/]/).pop()!
      const kept = join(into, name)
      writeFileSync(kept, readFileSync(file))
      const probe = join(into, '_probe.html')
      writeFileSync(
        probe,
        `<body style="margin:0;background:#000"><video muted src="${pathToFileURL(kept).href}" style="width:100vw;height:100vh;display:block"></video>`
      )
      const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
      await page.goto(pathToFileURL(probe).href)
      const info = await page.evaluate(async () => {
        const v = document.querySelector('video')!
        if (v.readyState < 2)
          await new Promise((done, fail) => {
            v.onloadeddata = done
            v.onerror = () => fail(new Error('This video can’t be played.'))
          })
        return { seconds: v.duration, width: v.videoWidth, height: v.videoHeight }
      })
      const tall = info.height > info.width
      await page.setViewportSize(tall ? { width: 405, height: 720 } : { width: 960, height: 540 })
      for (const part of [0.08, 0.3, 0.5, 0.7, 0.92]) {
        await page.evaluate(
          (t) =>
            new Promise((done) => {
              const v = document.querySelector('video')!
              v.onseeked = () => requestAnimationFrame(() => done(null))
              v.currentTime = t
            }),
          info.seconds * part
        )
        await page.waitForTimeout(150)
        await page.screenshot({
          path: join(
            into,
            `${name.replace(/\.mp4$/, '')}-${String(Math.round(part * 100)).padStart(2, '0')}.jpg`
          ),
          type: 'jpeg',
          quality: 82
        })
      }
      await page.close()
      out.push({ name, ...info, mb: Math.round(statSync(kept).size / 1e5) / 10 })
    }
  } finally {
    await browser.close()
  }
  return out
}

/** The dry run's agent of the moment: the engine's one model answers with it. */
let agent: ((body: Record<string, unknown>, step: number) => ScriptedTurn) | null = null
let step = 0

async function runOne(
  engine: Engine,
  folder: string,
  run: BenchRun,
  model: string,
  base: string
): Promise<Row> {
  const row: Row = {
    model,
    run: run.id,
    title: run.title,
    result: 'skipped',
    why: '',
    findings: [],
    status: '',
    steps: 0,
    tokensIn: 0,
    costUsd: 0,
    seconds: 0,
    asked: [],
    tools: [],
    videos: [],
    errors: [],
    said: ''
  }
  if (spent >= MAX_USD) return { ...row, why: `the limit of $${MAX_USD} was reached` }
  const marketing = engine.parts.marketing
  const before = new Set(mp4s(folder))
  let text = run.brief(base)
  let fixId = ''
  let scenesBefore: RunFacts['scenesBefore']
  let savedId = ''
  if (run.kind === 'fix') {
    // The user opens the saved presentation in the editor and points at its first scene.
    const saved = marketing.videos.list().find((v) => v.title.includes(run.named))
    const video = saved ? marketing.videos.get(saved.id) : null
    if (!video)
      return { ...row, why: 'there is no saved presentation to fix (run "presentation" first)' }
    savedId = video.id
    scenesBefore = video.project.scenes
    const opened = await call(engine, 'POST', '/v1/marketing/video-fix-open', {
      id: video.id,
      project: video.project,
      scene: 0,
      at: 1,
      words: text
    })
    if (opened.status !== 200)
      return {
        ...row,
        result: 'fail',
        why: `the fix could not be opened: ${JSON.stringify(opened.body).slice(0, 160)}`
      }
    fixId = (opened.body.fix as VideoFix).id
    text = opened.body.request
  }
  agent = LIVE ? null : run.dry(base)
  step = 0
  const started = Date.now()
  const created = await call(engine, 'POST', '/v1/tasks', {
    text,
    model: `openrouter:${model}`,
    agent: 'Video maker'
  })
  const taskId: string = created.body.task.id
  if (fixId) await call(engine, 'POST', '/v1/marketing/video-fix-set', { fix: fixId, task: taskId })
  const end = started + MINUTES * 60_000
  const store = engine.parts.store
  for (;;) {
    for (const approval of store.listApprovals({ taskId, status: 'pending' })) {
      row.asked.push(approval.tool)
      await call(engine, 'POST', `/v1/approvals/${approval.id}`, { answer: 'approve' })
    }
    const now = store.getTask(taskId)!
    if (now.status !== 'running' && now.status !== 'waiting') break
    if (Date.now() > end) {
      await call(engine, 'POST', `/v1/tasks/${taskId}/cancel`, {})
      row.why = `it did not finish in ${MINUTES} minutes`
      break
    }
    await new Promise((r) => setTimeout(r, 200))
  }
  const task = store.getTask(taskId)!
  spent += task.costUsd
  const messages = store.listMessages(taskId).map((m) => m.message)
  const failed = new Set(
    messages.flatMap((m) => (m.role === 'tool' && m.isError ? [m.callId] : []))
  )
  const outputs = new Map(
    messages.flatMap((m) => (m.role === 'tool' ? [[m.callId, m.output] as const] : []))
  )
  const calls = messages.flatMap((m) =>
    m.role === 'assistant'
      ? (m.toolCalls ?? []).map((c) => ({
          name: c.name,
          input: (c.input ?? {}) as Record<string, unknown>,
          failed: failed.has(c.id),
          output: (outputs.get(c.id) ?? '').slice(0, 4000)
        }))
      : []
  )
  const model$ = store.listActivity(taskId).filter((a) => a.kind === 'model')
  const made = mp4s(folder).filter((f) => !before.has(f))
  const videos = await look(made, join(OUT, model.replace(/[^a-z0-9.-]/gi, '-'), run.id))
  const saved =
    run.kind === 'fix'
      ? marketing.videos.get(savedId)
      : (marketing.videos
          .list()
          .map((v) => marketing.videos.get(v.id))
          .find((v) => v?.project.title.toLowerCase().includes(run.named.toLowerCase())) ?? null)
  const facts: RunFacts = {
    status: task.status,
    calls,
    asked: row.asked,
    videos,
    project: saved?.project ?? null,
    fix: fixId ? (marketing.fixes.list(savedId).find((f) => f.id === fixId) ?? null) : undefined,
    scenesBefore,
    scenesAfter: run.kind === 'fix' ? saved?.project.scenes : undefined
  }
  // The dry run's agent is written to be sent back by the build: that is checked too.
  const findings = [...judge(run, facts), ...(LIVE ? [] : judgeSentBack(run, facts))]
  // The checks themselves are checked: a result broken on purpose must not pass.
  if (findings.every((f) => f.pass))
    expect(
      judge(run, spoil(run, facts)).some((f) => !f.pass),
      `${run.id}: the checks pass a broken result`
    ).toBe(true)
  const wrong = findings.filter((f) => !f.pass)
  const last = messages.filter((m) => m.role === 'assistant').at(-1)
  return {
    ...row,
    result: wrong.length ? 'fail' : 'pass',
    why: wrong.map((f) => `${f.check}: ${f.why}`).join('; ') || row.why,
    findings,
    status: task.status,
    steps: model$.length,
    tokensIn: model$.reduce(
      (sum, a) => sum + Number(/(\d+) tokens in/.exec(a.summary)?.[1] ?? 0),
      0
    ),
    costUsd: task.costUsd,
    seconds: Math.round((Date.now() - started) / 1000),
    tools: calls.map((c) => (c.failed ? `${c.name} (failed)` : c.name)),
    videos,
    errors: messages.flatMap((m) =>
      m.role === 'tool' && m.isError
        ? [`${m.name}: ${m.output.replace(/\s+/g, ' ').slice(0, 300)}`]
        : []
    ),
    sentBack: calls
      .filter((c) => c.name === 'promo_video' && (c.output ?? '').includes('NOT made'))
      .map((c) => (c.output ?? '').slice(0, 6000)),
    resultChars: messages.reduce((sum, m) => sum + (m.role === 'tool' ? m.output.length : 0), 0),
    said: last && last.role === 'assistant' ? last.text.replace(/\s+/g, ' ').slice(0, 300) : ''
  }
}

function report(): string {
  const lines = [
    `# Video benchmark (${LABEL}), ${DAY}`,
    '',
    LIVE
      ? `A real model made these. Spent $${spent.toFixed(2)} of at most $${MAX_USD}.`
      : 'The dry run: a scripted agent did each job, so this proves the harness and the checks, not the Video maker. No model was called and nothing was spent.',
    '',
    'Each run is judged by its files, its saved video and what was asked. The nine areas of the baseline (speed and cost, the file, brand, editing, layout, showing the product, motion, captions, music and sound) are scored by eye from the frames beside the videos.',
    ''
  ]
  for (const model of MODELS) {
    const mine = rows.filter((r) => r.model === model)
    if (!mine.length) continue
    const ran = mine.filter((r) => r.result !== 'skipped')
    lines.push(
      `## ${model}`,
      '',
      `**${ran.filter((r) => r.result === 'pass').length} of ${ran.length} runs passed**, $${mine.reduce((s, r) => s + r.costUsd, 0).toFixed(3)}, ${Math.round(mine.reduce((s, r) => s + r.seconds, 0) / 60)} min, ${mine.reduce((s, r) => s + r.steps, 0)} model steps, ${Math.round(mine.reduce((s, r) => s + r.tokensIn, 0) / 1000)}k tokens read.`,
      '',
      '| Run | Result | Checks | Steps | Cost | Time | Asked | Videos |',
      '| --- | --- | ---: | ---: | ---: | ---: | --- | --- |'
    )
    for (const r of mine)
      lines.push(
        `| ${r.run} | ${r.result} | ${r.findings.filter((f) => f.pass).length}/${r.findings.length} | ${r.steps} | $${r.costUsd.toFixed(3)} | ${r.seconds}s | ${r.asked.join(', ') || 'nothing'} | ${r.videos.map((v) => `${v.width}×${v.height} ${v.seconds.toFixed(0)}s`).join(', ') || 'none'} |`
      )
    lines.push('')
    for (const r of mine) {
      lines.push(`### ${r.run}: ${r.title}`, '')
      if (r.result === 'skipped') {
        lines.push(`Skipped: ${r.why}.`, '')
        continue
      }
      lines.push(`Tools, in order: ${r.tools.join(' → ') || 'none'}.`, '')
      for (const f of r.findings)
        lines.push(`- ${f.pass ? 'pass' : '**FAIL**'} · ${f.check}${f.pass ? '' : `: ${f.why}`}`)
      for (const e of r.errors) lines.push(`- a tool call failed · ${e}`)
      if (r.said) lines.push('', `It said: ${r.said}`)
      lines.push('')
    }
  }
  return lines.join('\n')
}

describe.skipIf(!key || !channel)('the video benchmark', () => {
  let titan: { server: Server; base: string }
  let bakery: { server: Server; base: string }

  beforeAll(async () => {
    titan = await serve(TITAN_SITE)
    bakery = await serve(BAKERY_SITE)
  })

  afterAll(async () => {
    await new Promise((r) => titan?.server.close(r))
    await new Promise((r) => bakery?.server.close(r))
    if (!rows.length) return
    const text = report()
    const file = join(__dirname, 'results', `video-bench-${LABEL}-${DAY}`)
    writeFileSync(`${file}.md`, text)
    writeFileSync(`${file}.json`, JSON.stringify({ day: DAY, live: LIVE, spent, rows }, null, 2))
    console.log(`\n${text}`)
  })

  for (const model of MODELS)
    it(
      `${model} does the four jobs`,
      async () => {
        // Each model starts from nothing: its own data, folder and brand kit.
        const dataDir = tempFolder('titan117-video-bench-')
        const folder = tempFolder('titan117-video-work-')
        const fake = scripted((body) =>
          agent ? agent(body, step++) : { text: 'No job.', cost: 0 }
        )
        const engine = await startEngine({
          dataDir,
          appVersion: '0.0.0-bench',
          coreDirs: [dataDir],
          allowedOrigins: ['titan117://app'],
          openRouterKey: key!,
          locked: false,
          // The dry run has no natural voice: a speech call is refused, so the laptop's voice reads
          // (the fallback every video has), and only the model's own calls count as its steps.
          ...(LIVE
            ? {}
            : {
                fetch: ((input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) =>
                  String(input instanceof Request ? input.url : input).includes('/audio/speech')
                    ? Promise.resolve(
                        new Response('{"error":{"message":"dry run"}}', { status: 503 })
                      )
                    : fake.fetch(input, init)) as typeof fetch
              }),
          budget: { maxSteps: STEPS, maxSeconds: MINUTES * 60, maxCostUsd: RUN_USD, maxRepeats: 3 },
          loadLlama: async () => {
            throw new Error('No local model here.')
          },
          probeLlama: async () => ({ ok: true, gpu: null, vramBytes: 0, gpuName: null }),
          embedder: null
        })
        try {
          // The app ships with the questions off (decisions §93); the one approval is what is
          // measured here, so the benchmark runs with them on.
          engine.setProtections(ALL_PROTECTIONS)
          engine.addFolder(folder)
          await call(engine, 'PUT', '/v1/settings', { defaultModel: `openrouter:${model}` })
          for (const run of LIVE ? RUNS : [...RUNS, ...DRY_ONLY]) {
            if (ONLY.length && !ONLY.includes(run.id)) continue
            const base = run.site === 'titan' ? titan.base : bakery.base
            let row: Row
            try {
              row = await runOne(engine, folder, run, model, base)
            } catch (error) {
              row = {
                model,
                run: run.id,
                title: run.title,
                result: 'fail',
                why: `the harness failed: ${(error as Error).message.split('\n')[0].slice(0, 200)}`,
                findings: [],
                status: '',
                steps: 0,
                tokensIn: 0,
                costUsd: 0,
                seconds: 0,
                asked: [],
                tools: [],
                videos: [],
                errors: [],
                said: ''
              }
            }
            rows.push(row)
            console.log(
              `${row.result.padEnd(7)} ${row.run} ($${row.costUsd.toFixed(3)}, ${row.seconds}s) ${row.why}`
            )
          }
        } finally {
          await engine.close()
        }
        const mine = rows.filter((r) => r.model === model)
        // The dry run must pass whole: it is the proof that a paid run is judged rightly.
        if (!LIVE)
          expect(mine.filter((r) => r.result !== 'pass').map((r) => `${r.run}: ${r.why}`)).toEqual(
            []
          )
        // A paid run is a measurement: it fails here only when nothing ran at all.
        else expect(mine.some((r) => r.result !== 'skipped')).toBe(true)
      },
      (RUNS.length + DRY_ONLY.length) * (MINUTES + 2) * 60_000
    )
})
