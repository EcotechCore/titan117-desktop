// The speed test for computer use (decisions §90.7). No real model and no real desktop:
// a faked model that streams its reply at a fixed pace, and a faked helper that takes a
// fixed time for each command. What is left is our own time, stage by stage:
//
//   first line      from the request to the model until its first line is at the helper
//   parsing         reading one line of the reply
//   permission      from a complete line until the helper is asked to act: the line as a
//                   call, the permission layer, the app's level, the control found again
//   helper action   the helper's own time for one action (faked, so it is what we set)
//   next frame      from the end of the reply until the next request, with the new frame
//
// and the same three actions done with one reply of lines and with a tool call a turn.
//
// `pnpm bench:computer` compares with the limits saved in computer-speed.json and fails
// on a clear slowdown; `pnpm bench:computer --save` writes the numbers of this machine.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { parseLine } from '../../src/engine/lib/computer/lines'
import { matchPhrase } from '../../src/shared/computer-phrases'
import { createComputerHost } from '../../src/engine/lib/computer/service'
import type { ComputerHelper } from '../../src/engine/lib/computer/helper'
import { fakeComputer, someWindows } from '../fakes'
import { call, MODEL, tempFolder, testEngine, until, type TestEngine } from '../helpers'

/** The faked pace, in milliseconds. Real ones are far slower; ours is what is measured. */
const PACE = {
  /** The model's time to its first token. */
  firstToken: 200,
  /** Between two lines of a reply. */
  perLine: 40,
  /** The helper: an action, a frame, reading or finding controls. */
  action: 20,
  frame: 25,
  read: 5
}
const RUNS = 5
const FILE = join(__dirname, 'computer-speed.json')
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}
const round = (ms: number): number => Math.round(ms * 10) / 10

interface Reply {
  lines?: string[]
  toolCalls?: { name: string; input: Record<string, unknown> }[]
  text?: string
}

/** A model that streams: its first token after a while, then a line at a time. */
function streamingModel(replies: Reply[]): {
  fetch: typeof fetch
  /** When each request arrived, and when each line of each reply was complete. */
  requests: number[]
  emitted: number[][]
  ended: number[]
} {
  const requests: number[] = []
  const emitted: number[][] = []
  const ended: number[] = []
  let index = 0
  const fake = (async (input: RequestInfo | URL) => {
    if (String(input).endsWith('/models'))
      return Response.json({
        data: [
          {
            id: 'test/model',
            name: 'Test model',
            context_length: 8000,
            pricing: { prompt: '0.000001', completion: '0.000002' },
            supported_parameters: ['tools']
          }
        ]
      })
    const n = index++
    const reply = replies[Math.min(n, replies.length - 1)]
    requests[n] = performance.now()
    emitted[n] = []
    const encoder = new TextEncoder()
    const data = (frame: unknown): Uint8Array =>
      encoder.encode(`data: ${JSON.stringify(frame)}\n\n`)
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        await sleep(PACE.firstToken)
        for (const [i, line] of (reply.lines ?? []).entries()) {
          if (i) await sleep(PACE.perLine)
          emitted[n].push(performance.now())
          controller.enqueue(data({ choices: [{ delta: { content: `${line}\n` } }] }))
        }
        if (reply.text) controller.enqueue(data({ choices: [{ delta: { content: reply.text } }] }))
        for (const [i, toolCall] of (reply.toolCalls ?? []).entries())
          controller.enqueue(
            data({
              choices: [
                {
                  delta: {
                    tool_calls: [
                      {
                        index: i,
                        id: `call_${n}_${i}`,
                        function: { name: toolCall.name, arguments: JSON.stringify(toolCall.input) }
                      }
                    ]
                  }
                }
              ]
            })
          )
        ended[n] = performance.now()
        controller.enqueue(
          data({ choices: [], usage: { prompt_tokens: 10, completion_tokens: 5, cost: 0.001 } })
        )
        controller.enqueue(encoder.encode('data: [DONE]\n\n'))
        controller.close()
      }
    })
    return new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } })
  }) as typeof fetch
  return { fetch: fake, requests, emitted, ended }
}

const ACTIONS = new Set([
  'click',
  'type',
  'key',
  'scroll',
  'drag',
  'control-press',
  'control-fill',
  'scroll-direct',
  'type-direct'
])
const PHRASES_FILE = join(__dirname, 'computer-phrases.json')

/** A desktop whose helper takes a fixed time for each command, and says when it was asked. */
function timedDesktop(direct = false): {
  host: ReturnType<typeof createComputerHost>
  log: { cmd: string; at: number; done: number }[]
} {
  const windows = someWindows()
  // `direct`: the app takes input sent straight to its window (decisions §90.10).
  for (const w of windows) w.direct = direct
  const fake = fakeComputer(windows)
  const log: { cmd: string; at: number; done: number }[] = []
  const timed: ComputerHelper = {
    ...fake.helper,
    async call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
      const entry = { cmd, at: performance.now(), done: 0 }
      log.push(entry)
      const wait = ACTIONS.has(cmd)
        ? PACE.action
        : cmd === 'frame' || cmd === 'screenshot'
          ? PACE.frame
          : cmd === 'controls' || cmd === 'control-peek' || cmd === 'at'
            ? PACE.read
            : 0
      if (wait) await sleep(wait)
      const answer = await fake.helper.call<T>(cmd, args)
      entry.done = performance.now()
      return answer
    }
  }
  const host = createComputerHost({
    helper: () => timed,
    problem: () => null,
    settings: () => fake.settings,
    own: () => [],
    lockPollMs: 1000,
    stepSettleMs: 1,
    launchWaitMs: 50
  })
  return { host, log }
}

const plan = { name: 'computer_plan', input: { plan: 'Tidy the note', apps: ['Notes'] } }

describe('how fast a step of computer use is (decisions §90.7)', () => {
  let engine: TestEngine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  /** One task from start to end; `mode` is the user's choice in Settings. */
  async function task(
    replies: Reply[],
    mode: 'lines' | 'tools'
  ): Promise<{
    model: ReturnType<typeof streamingModel>
    log: ReturnType<typeof timedDesktop>['log']
    /** From the plan's approval to the end of the task. */
    total: number
  }> {
    const desktop = timedDesktop()
    const model = streamingModel([{ toolCalls: [plan] }, ...replies])
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: desktop.host })
    await call(engine, 'PUT', '/v1/computer-settings', { action: 'lines', lines: mode })
    // The small model's quick checks (decisions §90.9) are a model's time, not ours: off here.
    await call(engine, 'PUT', '/v1/computer-settings', { action: 'checks', checks: 'off' })
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'Tidy the note',
      model: MODEL
    })
    const taskId = body.task.id as string
    const card = await until(
      () => engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0],
      10_000
    )
    const from = performance.now()
    await call(engine, 'POST', `/v1/approvals/${card.id}`, { answer: 'approve' })
    await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)
    const total = performance.now() - from
    const status = (await call(engine, 'GET', `/v1/tasks/${taskId}`)).body.task.status
    expect(status, 'the task finished').toBe('done')
    await engine.close()
    engine = null
    return { model, log: desktop.log, total }
  }

  it('times each stage and compares with the saved numbers', async () => {
    // Parsing: one line of a reply, over many.
    const sample = ['click #12', 'type #4 "March totals"', 'key ctrl+s', 'scroll #3 down 3']
    const many = 40_000
    const parseFrom = performance.now()
    for (let i = 0; i < many; i++) parseLine(sample[i % sample.length])
    const parsingMs = (performance.now() - parseFrom) / many

    const firstLine: number[] = []
    const permission: number[] = []
    const helperAction: number[] = []
    const nextFrame: number[] = []
    const withLines: number[] = []
    const withTools: number[] = []
    let requestsWithLines = 0
    let requestsWithTools = 0

    for (let run = 0; run < RUNS; run++) {
      // The same work twice: read the screen, then press Save, fill the text, press ctrl+s.
      const lines = await task(
        [
          { lines: ['screenshot'] },
          { lines: ['click #2', 'type #1 "March totals"', 'key ctrl+s'] },
          { lines: ['done "Saved the note"'] }
        ],
        'lines'
      )
      const acts = lines.log.filter((entry) => ACTIONS.has(entry.cmd))
      expect(acts.map((a) => a.cmd)).toEqual(['control-press', 'control-fill', 'key'])
      // The reply with the three actions is the third request (plan, look, act).
      const asked = lines.model.requests[2]
      const emitted = lines.model.emitted[2]
      const after = (at: number): (typeof lines.log)[number] =>
        lines.log.find((entry) => entry.at >= at)!
      // The first line is at the helper while the model is still writing the second.
      const first = after(emitted[0])
      firstLine.push(first.at - asked - PACE.firstToken)
      expect(first.at, 'the first line runs before the reply ends').toBeLessThan(
        lines.model.ended[2]
      )
      // From a complete line to the helper being asked about it.
      emitted.forEach((at) => permission.push(after(at).at - at))
      acts.forEach((a) => helperAction.push(a.done - a.at))
      // From the end of the reply to the next request, which carries the new frame.
      const lastDone = Math.max(lines.model.ended[2], acts[2].done)
      nextFrame.push(lines.model.requests[3] - lastDone)
      withLines.push(lines.total)
      requestsWithLines = lines.model.requests.length

      const tools = await task(
        [
          { toolCalls: [{ name: 'computer_look', input: {} }] },
          { toolCalls: [{ name: 'computer_click', input: { control: 2 } }] },
          {
            toolCalls: [{ name: 'computer_type', input: { control: 1, text: 'March totals' } }]
          },
          { toolCalls: [{ name: 'computer_key', input: { keys: 'ctrl+s' } }] },
          { text: 'Saved the note' }
        ],
        'tools'
      )
      expect(tools.log.filter((entry) => ACTIONS.has(entry.cmd)).map((a) => a.cmd)).toEqual([
        'control-press',
        'control-fill',
        'key'
      ])
      withTools.push(tools.total)
      requestsWithTools = tools.model.requests.length
    }

    const results = {
      firstLineMs: round(median(firstLine)),
      parsingMs: Math.round(parsingMs * 10_000) / 10_000,
      permissionMs: round(median(permission)),
      helperActionMs: round(median(helperAction)),
      nextFrameMs: round(median(nextFrame)),
      threeActionsWithLinesMs: round(median(withLines)),
      threeActionsWithToolCallsMs: round(median(withTools)),
      modelRequestsWithLines: requestsWithLines,
      modelRequestsWithToolCalls: requestsWithTools
    }
    console.log(JSON.stringify(results, null, 2))

    if (process.env['BENCH_SAVE']) {
      const saved = {
        what: 'Computer use, step one of decision 90: our own time for each stage of a step, with a faked model and a faked helper. Written by `pnpm bench:computer --save`; `pnpm bench:computer` fails when a run is over a limit.',
        fakedPaceMs: PACE,
        runs: RUNS,
        results,
        limits: {
          // Our own time: a clear slowdown is several times the saved number, on any machine.
          firstLineMs: Math.max(40, Math.ceil(results.firstLineMs * 4)),
          parsingMs: 0.05,
          permissionMs: Math.max(40, Math.ceil(results.permissionMs * 4)),
          nextFrameMs: Math.max(120, Math.ceil(results.nextFrameMs * 3)),
          // Lines must stay clearly faster than a tool call a turn for the same actions.
          linesOverToolCalls: 0.85,
          modelRequestsWithLines: results.modelRequestsWithLines
        }
      }
      writeFileSync(FILE, `${JSON.stringify(saved, null, 2)}\n`)
      return
    }

    const { limits } = JSON.parse(readFileSync(FILE, 'utf8')) as {
      limits: Record<string, number>
    }
    expect(results.firstLineMs, 'first line').toBeLessThanOrEqual(limits['firstLineMs'])
    expect(results.parsingMs, 'parsing a line').toBeLessThanOrEqual(limits['parsingMs'])
    expect(results.permissionMs, 'permission check').toBeLessThanOrEqual(limits['permissionMs'])
    expect(results.nextFrameMs, 'next frame ready').toBeLessThanOrEqual(limits['nextFrameMs'])
    expect(
      results.threeActionsWithLinesMs / results.threeActionsWithToolCallsMs,
      'lines against tool calls'
    ).toBeLessThanOrEqual(limits['linesOverToolCalls'])
    // Each extra request to the model is seconds for a real one.
    expect(results.modelRequestsWithLines).toBeLessThanOrEqual(limits['modelRequestsWithLines'])
    expect(results.modelRequestsWithLines).toBeLessThan(results.modelRequestsWithToolCalls)
  }, 120_000)

  /**
   * Instant phrases (decisions §90.8): "scroll down" said by the user while the model is
   * thinking, against the same scroll asked of the model.
   */
  it('times an instant phrase against a model turn for the same step', async () => {
    const many = 40_000
    const said = ['scroll down', 'next tab', 'go back', 'open Notes', 'send it to Ana please']
    const matchFrom = performance.now()
    for (let i = 0; i < many; i++) matchPhrase(said[i % said.length])
    const matchingMs = (performance.now() - matchFrom) / many

    const toHelper: number[] = []
    const phrase: number[] = []
    const direct: number[] = []
    const byModel: number[] = []
    let requests = 0

    for (let run = 0; run < RUNS; run++) {
      for (const takesDirect of [false, true]) {
        // The model is thinking about its next step (its first token is still to come).
        const desktop = timedDesktop(takesDirect)
        const model = streamingModel([{ toolCalls: [plan] }, { text: 'Done.' }])
        engine = await testEngine({
          fetch: model.fetch,
          folder: tempFolder(),
          computer: desktop.host
        })
        await call(engine, 'PUT', '/v1/computer-settings', { action: 'checks', checks: 'off' })
        const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Tidy', model: MODEL })
        const taskId = body.task.id as string
        const card = await until(
          () => engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0],
          10_000
        )
        await call(engine, 'POST', `/v1/approvals/${card.id}`, { answer: 'approve' })
        await until(() => model.requests.length === 2, 10_000)
        const before = model.requests.length
        const from = performance.now()
        const sent = await call(engine, 'POST', `/v1/tasks/${taskId}/messages`, {
          text: 'scroll down'
        })
        expect(sent.status).toBe(200)
        const cmd = takesDirect ? 'scroll-direct' : 'scroll'
        const done = await until(() => desktop.log.find((e) => e.cmd === cmd && e.done), 10_000)
        const first = desktop.log.find((e) => e.at >= from)!
        if (takesDirect) direct.push(done.done - from)
        else {
          toHelper.push(first.at - from)
          phrase.push(done.done - from)
        }
        // No model was asked for it.
        expect(model.requests.length).toBe(before)
        requests = model.requests.length - before
        await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)
        await engine.close()
        engine = null
      }

      // The same scroll asked of the model: one turn, from the request to the wheel turned.
      const asked = await task(
        [{ lines: ['screenshot'] }, { lines: ['scroll #1 down 3'] }, { lines: ['done "ok"'] }],
        'lines'
      )
      const wheel = asked.log.find((e) => e.cmd === 'scroll' && e.done)!
      byModel.push(wheel.done - asked.model.requests[2])
    }

    const results = {
      matchingMs: Math.round(matchingMs * 10_000) / 10_000,
      phraseToHelperMs: round(median(toHelper)),
      phraseMs: round(median(phrase)),
      phraseSentToTheWindowMs: round(median(direct)),
      sameStepByTheModelMs: round(median(byModel)),
      modelRequestsForAPhrase: requests
    }
    console.log(JSON.stringify(results, null, 2))

    if (process.env['BENCH_SAVE']) {
      const saved = {
        what: 'Computer use, step two of decision 90: an instant phrase ("scroll down") from the user\'s message to the wheel turned, with a faked model and a faked helper, against the same step asked of the model. Written by `pnpm bench:computer --save`; `pnpm bench:computer` fails when a run is over a limit.',
        fakedPaceMs: PACE,
        runs: RUNS,
        results,
        limits: {
          matchingMs: 0.05,
          phraseToHelperMs: Math.max(40, Math.ceil(results.phraseToHelperMs * 4)),
          // A phrase must stay clearly faster than a turn of the model for the same step.
          phraseOverModel: 0.5,
          modelRequestsForAPhrase: 0
        }
      }
      writeFileSync(PHRASES_FILE, `${JSON.stringify(saved, null, 2)}\n`)
      return
    }

    const { limits } = JSON.parse(readFileSync(PHRASES_FILE, 'utf8')) as {
      limits: Record<string, number>
    }
    expect(results.matchingMs, 'matching a phrase').toBeLessThanOrEqual(limits['matchingMs'])
    expect(results.phraseToHelperMs, 'phrase to helper').toBeLessThanOrEqual(
      limits['phraseToHelperMs']
    )
    expect(
      results.phraseMs / results.sameStepByTheModelMs,
      'a phrase against the model'
    ).toBeLessThanOrEqual(limits['phraseOverModel'])
    expect(results.modelRequestsForAPhrase).toBe(limits['modelRequestsForAPhrase'])
  }, 120_000)
})
