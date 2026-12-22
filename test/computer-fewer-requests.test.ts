// Fewer model requests in a computer-use task (decisions §105), after the benchmark with
// a real model showed three requests going by before the first action: the open apps are
// listed before a desktop task's first step, the plan's answer comes with the screen and
// its numbered controls, a reply of lines may end the task with `done`, and only the
// latest lists of controls are sent again. Every one of them is still a call through the
// permission layer, and what the screen shows is still marked as data.
import { afterEach, describe, expect, it } from 'vitest'
import type { ChatMessage } from '../src/shared/protocol'
import { DEFAULT_PROTECTIONS } from '../src/shared/protections'
import { PAUSED_CONTINUING } from '../src/engine/lib/computer/companion'
import { LINES_RULES } from '../src/engine/lib/computer/lines'
import {
  PLAN_WORKS_BESIDE_FREE,
  RESUME_AFTER_MS,
  TOOK_OVER_LOG,
  waitingFor,
  WAITS_FOR_QUIET_LINE
} from '../src/engine/lib/computer/service'
import { KEPT_LISTS, OLD_LIST_NOTE, withLatestLists } from '../src/engine/runtime'
import { wrapUntrusted } from '../src/engine/untrusted'
import { fakeBrowser, fakeComputer, someWindows, type FakeComputer } from './fakes'
import { call, MODEL, scripted, tempFolder, testEngine, until, type TestEngine } from './helpers'

type Turn = { text?: string; toolCalls?: { name: string; input: Record<string, unknown> }[] }
type Sent = { role: string; content?: unknown; tool_calls?: { function: { name: string } }[] }

const plan = { name: 'computer_plan', input: { plan: 'Write Hello and save', apps: ['Notes'] } }
const look = { name: 'computer_look', input: {} }

describe('fewer model requests in a computer-use task (decisions §105)', () => {
  let engine: TestEngine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  async function run(
    turns: Turn[],
    body: Record<string, unknown>,
    computer: FakeComputer | null = fakeComputer(someWindows())
  ): Promise<{
    taskId: string
    computer: FakeComputer | null
    /** The conversation as each model request held it. */
    sent: Sent[][]
    tools: string[]
    answer: string
    status: string
  }> {
    if (computer) computer.background = true
    const all = [...turns, { text: 'Done.' }]
    const model = scripted((_body, n) => all[Math.min(n, all.length - 1)]!)
    engine = await testEngine({
      fetch: model.fetch,
      browser: fakeBrowser().host,
      folder: tempFolder(),
      ...(computer ? { computer: computer.host } : {}),
      protections: DEFAULT_PROTECTIONS
    })
    const made = await call(engine, 'POST', '/v1/tasks', { model: MODEL, ...body })
    const taskId = made.body.task.id as string
    await until(async () => {
      const pending = engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0]
      if (pending) {
        await call(engine!, 'POST', `/v1/approvals/${pending.id}`, { answer: 'approve' })
        return false
      }
      return !engine!.parts.runtime.isRunning(taskId)
    }, 20_000)
    const detail = (await call(engine, 'GET', `/v1/tasks/${taskId}`)).body
    const activity = detail.activity as { kind: string; tool: string | null }[]
    const messages = detail.messages as { message: { role: string; text?: string } }[]
    return {
      taskId,
      computer,
      sent: model.requests
        .filter((r) => Array.isArray(r.body.messages))
        .map((r) => r.body.messages as Sent[]),
      tools: activity.filter((a) => a.kind === 'tool').map((a) => a.tool!),
      answer: messages.filter((m) => m.message.role === 'assistant').at(-1)?.message.text ?? '',
      status: detail.task.status
    }
  }
  const text = (m: Sent | undefined): string =>
    typeof m?.content === 'string' ? m.content : JSON.stringify(m?.content ?? '')
  const calls = (messages: Sent[]): string[] =>
    messages.flatMap((m) => (m.tool_calls ?? []).map((c) => c.function.name))

  it('a desktop task is done in two model requests: the plan, then the lines with done', async () => {
    const t = await run(
      [
        { toolCalls: [plan] },
        { text: 'type #1 "Hello"\nclick #2\ndone "Wrote Hello and saved"\n' }
      ],
      { text: 'write Hello in Notes and save it', computer: true }
    )
    expect(t.status).toBe('done')
    expect(t.sent).toHaveLength(2)
    expect(t.computer!.actions).toEqual(['fill Text Hello', 'press Save'])
    expect(t.answer).toBe('Wrote Hello and saved')
    // Each was a call through the permission layer, in the activity log like any other.
    expect(t.tools).toEqual([
      'computer_apps',
      'computer_plan',
      'computer_look',
      'computer_type',
      'computer_click'
    ])
  })

  it('lists the open apps before the first step, marked as data', async () => {
    const t = await run([{ toolCalls: [plan] }], { text: 'save the note', computer: true })
    const first = t.sent[0]!
    expect(calls(first)).toEqual(['computer_apps'])
    const listed = first.find((m) => m.role === 'tool')
    expect(text(listed)).toMatch(/UNTRUSTED-DATA/)
    expect(text(listed)).toMatch(/Notes/)
  })

  it('shows the screen and its numbered controls with the plan’s answer', async () => {
    const t = await run([{ toolCalls: [plan] }], { text: 'save the note', computer: true })
    const second = t.sent[1]!
    expect(calls(second)).toEqual(['computer_apps', 'computer_plan', 'computer_look'])
    const seen = second.filter((m) => m.role === 'tool').at(-1)
    expect(text(seen)).toMatch(/UNTRUSTED-DATA/)
    expect(text(seen)).toMatch(/#2 Button \\?"Save\\?"/)
  })

  it('does not look twice when the model looks in the plan’s own reply', async () => {
    const t = await run([{ toolCalls: [plan, look] }], { text: 'save the note', computer: true })
    expect(t.tools.filter((n) => n === 'computer_look')).toHaveLength(1)
  })

  it('shows the screen after a reply of tool calls that acted, once, and the model need not ask', async () => {
    const type = { name: 'computer_type', input: { text: 'Hello', control: 1 } }
    const click = { name: 'computer_click', input: { control: 2 } }
    const t = await run([{ toolCalls: [plan] }, { toolCalls: [type, click] }, { text: 'Saved.' }], {
      text: 'write Hello in Notes and save it',
      computer: true
    })
    expect(t.computer!.actions).toEqual(['fill Text Hello', 'press Save'])
    expect(t.tools).toEqual([
      'computer_apps',
      'computer_plan',
      'computer_look',
      'computer_type',
      'computer_click',
      'computer_look'
    ])
    // Three requests: the plan, the two steps, the answer.
    expect(t.sent).toHaveLength(3)
    expect(calls(t.sent[2]!).at(-1)).toBe('computer_look')
  })

  it('does not look again after a reply that ended by looking, or one that only read', async () => {
    const click = { name: 'computer_click', input: { control: 2 } }
    const t = await run(
      [
        { toolCalls: [plan] },
        { toolCalls: [click, look] },
        { toolCalls: [{ name: 'computer_controls', input: {} }] },
        { text: 'Saved.' }
      ],
      { text: 'save the note', computer: true }
    )
    // After the plan, and the model's own: no third.
    expect(t.tools.filter((n) => n === 'computer_look')).toHaveLength(2)
  })

  it('does not show the screen after a step that was refused', async () => {
    const t = await run(
      [{ toolCalls: [plan] }, { toolCalls: [{ name: 'computer_click', input: { control: 99 } }] }],
      { text: 'save the note', computer: true }
    )
    expect(t.computer!.actions).toEqual([])
    expect(t.tools.filter((n) => n === 'computer_look')).toHaveLength(1)
  })

  it('lists no apps for a task that isn’t a desktop task', async () => {
    const t = await run([{ text: 'Hello.' }], { text: 'say hello' })
    expect(t.tools).toEqual([])
    expect(t.computer!.commands).toEqual([])
    expect(t.sent[0]!.some((m) => m.role === 'tool')).toBe(false)
  })

  it('leaves the list out, and the task goes on, when this copy can’t use desktop apps', async () => {
    const t = await run(
      [{ text: 'I can’t reach your apps.' }],
      { text: 'save it', computer: true },
      null
    )
    expect(t.sent[0]!.some((m) => m.role === 'tool')).toBe(false)
    expect(t.status).toBe('done')
  })

  it('does not list the apps again when the task goes on after its own steps', async () => {
    const t = await run([{ toolCalls: [plan] }, { text: 'click #2\n' }, { text: 'Saved.' }], {
      text: 'save the note',
      computer: true
    })
    expect(t.tools.filter((n) => n === 'computer_apps')).toHaveLength(1)
  })

  it('tells the model when a reply of lines may end with done', () => {
    expect(LINES_RULES).toMatch(/end the same reply with done/)
    expect(LINES_RULES).toMatch(/a line that fails stops the reply before done/)
  })
})

describe('a task goes on 1.5 seconds after the user lets go (decisions §105.8)', () => {
  it('waits 1.5 seconds, and says that number wherever it says one', () => {
    expect(RESUME_AFTER_MS).toBe(1500)
    for (const words of [
      TOOK_OVER_LOG,
      waitingFor('Notes'),
      PLAN_WORKS_BESIDE_FREE,
      WAITS_FOR_QUIET_LINE,
      PAUSED_CONTINUING
    ]) {
      expect(words).toMatch(/1\.5 s/)
      expect(words).not.toMatch(/\b3 s/)
    }
  })
})

describe('only the latest lists of controls are sent again', () => {
  const list = (n: number): string =>
    wrapUntrusted(
      Array.from({ length: 40 }, (_, i) => `#${i + 1} Button "Item ${n}-${i}" at (10, ${i})`).join(
        '\n'
      ),
      'computer_look'
    )
  const tool = (name: string, output: string, isError = false): ChatMessage => ({
    role: 'tool',
    callId: `c${Math.random()}`,
    name,
    output,
    ...(isError ? { isError: true } : {})
  })
  const out = (m: ChatMessage): string => (m.role === 'tool' ? m.output : '')

  it('replaces an older list with a note and keeps what the engine said before it', () => {
    const messages: ChatMessage[] = [
      { role: 'user', text: 'Tidy' },
      tool('computer_look', `Of your 2 lines: click #2 ran.\n\n${list(1)}`),
      tool('computer_controls', list(2)),
      tool('computer_look', list(3)),
      tool('computer_find', list(4))
    ]
    const sent = withLatestLists(messages)
    expect(KEPT_LISTS).toBe(2)
    expect(out(sent[1]!)).toBe(`Of your 2 lines: click #2 ran.\n\n${OLD_LIST_NOTE}`)
    expect(out(sent[2]!)).toBe(OLD_LIST_NOTE)
    expect(out(sent[3]!)).toBe(out(messages[3]!))
    expect(out(sent[4]!)).toBe(out(messages[4]!))
    // What is stored is not changed: only what is sent.
    expect(out(messages[1]!)).toMatch(/Item 1-0/)
  })

  it('leaves other tools, refusals and short answers as they are', () => {
    const messages: ChatMessage[] = [
      tool('files_read', list(1)),
      tool('computer_look', list(2), true),
      tool('computer_find', wrapUntrusted('Nothing is named like that.', 'computer_find')),
      tool('computer_look', list(3)),
      tool('computer_look', list(4)),
      tool('computer_look', list(5))
    ]
    const sent = withLatestLists(messages)
    expect(sent.slice(0, 3)).toEqual(messages.slice(0, 3))
    expect(out(sent[3]!)).toBe(OLD_LIST_NOTE)
    expect(sent.slice(4)).toEqual(messages.slice(4))
  })
})
