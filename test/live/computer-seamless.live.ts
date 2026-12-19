// Computer use without the questions, with a real model and the real helper on this
// laptop (decisions §99): what the owner did, spoken with the talk key. The task is
// started the way the window starts it after the key (`heard` and `computer`), with the
// app's own default protections. It must use the installed Edge through computer use,
// never Titan's own browser, and show no card.
//
// It opens a real Edge window at example.com and leaves it open. Nothing is typed into a
// window the user has open: an app they are using gets a window of the task's own.
//
//   pnpm build:helper
//   pnpm eval:computer-seamless              (Claude Sonnet 5.5 through OpenRouter)
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'

import { startEngine, type Engine } from '../../src/engine/lib/engine'
import { createBrowserHost } from '../../src/engine/lib/browser'
import { call, tempFolder } from '../helpers'

const MODEL = `openrouter:${process.env.TITAN_EVAL_MODEL ?? 'anthropic/claude-sonnet-5.5'}`
const HELPER = join(__dirname, '../../build/helper/titan-computer.exe')
const ASK = process.env.TITAN_EVAL_ASK ?? 'Open the Edge browser and go to example.com'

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
const can = !!key && process.platform === 'win32' && existsSync(HELPER)
let engine: Engine | null = null

afterAll(async () => {
  await engine?.close()
})

describe.skipIf(!can)(`a spoken desktop task with ${MODEL}`, () => {
  it('opens the installed Edge at example.com, with no card and no browser tool', async () => {
    const dataDir = tempFolder('titan117-seamless-data-')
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
    // Started as the window starts it after the talk key, through the local API.
    const made = await call(engine, 'POST', '/v1/tasks', {
      text: ASK,
      model: MODEL,
      heard: true,
      computer: true
    })
    expect(made.status).toBe(200)
    const taskId = made.body.task.id as string
    expect(made.body.task.desktop).toBe(true)

    const cards: string[] = []
    const end = Date.now() + 280_000
    while (engine.parts.runtime.isRunning(taskId) && Date.now() < end) {
      for (const approval of engine.parts.store.listApprovals({ taskId, status: 'pending' })) {
        // None is expected. One that shows is written down and denied: nothing is done.
        cards.push(approval.summary)
        engine.parts.permissions.answer(approval.id, 'deny', 'window')
      }
      await new Promise((r) => setTimeout(r, 100))
    }
    if (engine.parts.runtime.isRunning(taskId)) engine.parts.runtime.cancel(taskId)
    await engine.parts.runtime.settled(taskId)

    const task = engine.parts.store.getTask(taskId)!
    const activity = engine.parts.store.listActivity(taskId)
    const tools = activity.filter((a) => a.kind === 'tool' && a.tool).map((a) => a.tool!)
    const answer =
      [...engine.parts.store.listMessages(taskId)]
        .reverse()
        .map((m) => m.message)
        .find((m) => m.role === 'assistant' && m.text)?.text ?? ''
    const report = [
      `Ask: ${ASK}`,
      `Model: ${MODEL}`,
      `Status: ${task.status}${task.note ? ` (${task.note})` : ''}, ${task.steps} steps, $${task.costUsd.toFixed(3)}`,
      `Cards: ${cards.length ? cards.join(' | ') : 'none'}`,
      'Activity:',
      ...activity.map(
        (a) =>
          `- ${a.kind}${a.tool ? ` ${a.tool}` : ''}: ${a.summary.replace(/\s+/g, ' ').slice(0, 200)}`
      ),
      `Answer: ${answer.replace(/\s+/g, ' ').slice(0, 400)}`
    ].join('\n')
    console.log(report)
    if (process.env.TITAN_EVAL_REPORT) writeFileSync(process.env.TITAN_EVAL_REPORT, report)

    expect(cards).toEqual([])
    expect(tools.filter((t) => t.startsWith('browser_'))).toEqual([])
    expect(tools).toEqual(expect.arrayContaining(['computer_plan']))
    expect(activity.map((a) => a.summary).join('\n')).toMatch(/Edge/)
    expect(task.status).toBe('done')
  })
})
