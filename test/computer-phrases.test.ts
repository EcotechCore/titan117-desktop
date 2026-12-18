// Instant phrases (decisions §90.8): inside a running computer-use task, after its plan
// card, a short list of messages runs with no model call. Each goes through the permission
// layer, and none can press a final step.
import { afterEach, describe, expect, it } from 'vitest'
import { matchPhrase, PHRASE_KEYS } from '../src/shared/computer-phrases'
import { FINAL_STEP } from '../src/engine/lib/final-step'
import { fakeComputer, someWindows, type FakeComputer } from './fakes'
import { call, MODEL, scripted, tempFolder, testEngine, until, type TestEngine } from './helpers'
import type { ScriptedTurn } from './helpers'

let engine: TestEngine | null = null
afterEach(async () => {
  await engine?.close()
  engine = null
})

const pendingOf = (taskId: string) => () =>
  engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0]
const toolOutputs = (taskId: string): { name: string; output: string; isError?: boolean }[] =>
  engine!.parts.store
    .listMessages(taskId)
    .map((m) => m.message)
    .filter((m): m is Extract<typeof m, { role: 'tool' }> => m.role === 'tool')
const idle = (taskId: string): Promise<boolean> =>
  until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)
const say = (taskId: string, text: string): Promise<{ status: number }> =>
  call(engine!, 'POST', `/v1/tasks/${taskId}/messages`, { text })

describe('reading an instant phrase (decisions §90.8)', () => {
  it('knows the short list', () => {
    const calls: Record<string, unknown> = {
      'scroll down': { name: 'computer_scroll', input: { direction: 'down' } },
      'Scroll up.': { name: 'computer_scroll', input: { direction: 'up' } },
      'scroll down 5': { name: 'computer_scroll', input: { direction: 'down', amount: 5 } },
      'please scroll down by 3 times': {
        name: 'computer_scroll',
        input: { direction: 'down', amount: 3 }
      },
      'next tab': { name: 'computer_key', input: { keys: 'ctrl+tab' } },
      'Previous tab': { name: 'computer_key', input: { keys: 'ctrl+shift+tab' } },
      'go to the next tab': { name: 'computer_key', input: { keys: 'ctrl+tab' } },
      'go back': { name: 'computer_key', input: { keys: 'alt+left' } },
      back: { name: 'computer_key', input: { keys: 'alt+left' } },
      'open Mail': { name: 'computer_open_app', input: { app: 'Mail' } },
      'Open the Notes app': { name: 'computer_open_app', input: { app: 'Notes' } }
    }
    for (const [said, expected] of Object.entries(calls))
      expect(matchPhrase(said), said).toEqual({ kind: 'call', call: expected })
    expect(matchPhrase('again')).toEqual({ kind: 'again' })
    expect(matchPhrase('once more')).toEqual({ kind: 'again' })
    expect(matchPhrase('stop')).toEqual({ kind: 'stop' })
    expect(matchPhrase('Stop!')).toEqual({ kind: 'stop' })
  })

  it('leaves everything else to the model', () => {
    for (const said of [
      '',
      'scroll',
      'scroll down and click Send',
      'scroll down 500',
      'scroll down 0',
      'scroll to the bottom and delete it',
      'next',
      'go back to the invoice and send it',
      'open the report and fix the total',
      'open a new document',
      'open it',
      'open Mail, then send',
      'open "Mail"',
      'stop sending emails to Ana',
      'do not stop',
      'send',
      'send it',
      'press enter',
      'click Send',
      'delete',
      'submit',
      'pay',
      'yes',
      'ok',
      'scroll down\nclick #3',
      'x'.repeat(200)
    ])
      expect(matchPhrase(said), said).toBeNull()
  })

  it('has no key that could press a final step', () => {
    // Enter and Space press the focused button; Delete, Ctrl+Enter, Alt+S and Ctrl+P act.
    for (const keys of PHRASE_KEYS) {
      expect(keys).not.toMatch(/enter|space|delete|\bp\b|\bs\b|return|win/)
      expect(FINAL_STEP.test(keys)).toBe(false)
    }
    // Whatever is said, a phrase is a scroll, one of those keys, or opening an app.
    for (const said of [
      'scroll down',
      'scroll up 9',
      'next tab',
      'previous tab',
      'go back',
      'open Mail'
    ]) {
      const phrase = matchPhrase(said)
      if (phrase?.kind !== 'call') throw new Error(said)
      if (phrase.call.name === 'computer_key')
        expect(PHRASE_KEYS).toContain(phrase.call.input['keys'])
      else expect(['computer_scroll', 'computer_open_app']).toContain(phrase.call.name)
    }
  })
})

/**
 * A task whose plan is approved and whose model is thinking about its next step until
 * `go()` is called: the moment a user says a phrase.
 */
async function working(
  after: ScriptedTurn[] = [{ text: 'Done.' }],
  apps = ['Notes', 'Mail']
): Promise<{
  computer: FakeComputer
  taskId: string
  model: ReturnType<typeof scripted>
  go(): void
}> {
  const computer = fakeComputer(someWindows())
  const model = scripted([
    { toolCalls: [{ name: 'computer_plan', input: { plan: 'Tidy the notes', apps } }] },
    ...after
  ])
  let go: () => void = () => undefined
  const gate = new Promise<void>((resolve) => (go = resolve))
  let chats = 0
  const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const body = String(init?.body ?? '')
    if (!String(input).endsWith('/models') && body.includes('"test/model"') && chats++ === 1)
      await gate
    return model.fetch(input, init)
  }) as typeof globalThis.fetch
  engine = await testEngine({ fetch, folder: tempFolder(), computer: computer.host })
  const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Tidy', model: MODEL })
  const taskId = body.task.id as string
  const card = await until(pendingOf(taskId), 10_000)
  await call(engine, 'POST', `/v1/approvals/${card.id}`, { answer: 'approve' })
  await until(() => chats === 2, 10_000)
  return { computer, taskId, model, go }
}

describe('an instant phrase in a running computer-use task (decisions §90.8)', () => {
  it('runs with no model call, through the permission layer, and the model is told after', async () => {
    const t = await working()
    const asked = t.model.requests.length
    const cost = engine!.parts.store.getTask(t.taskId)!.costUsd
    expect((await say(t.taskId, 'scroll down')).status).toBe(200)
    expect((await say(t.taskId, 'next tab')).status).toBe(200)
    expect((await say(t.taskId, 'again')).status).toBe(200)
    expect((await say(t.taskId, 'go back')).status).toBe(200)
    await until(() => t.computer.actions.length === 4, 10_000)
    // Notes is in front: the wheel turned at its middle, and the keys went to it, in order.
    expect(t.computer.actions).toEqual([
      'scroll 400,300',
      'key ctrl+tab',
      'key ctrl+tab',
      'key alt+left'
    ])
    // No model was asked for any of it, not even the small one, and it cost nothing.
    expect(t.model.requests.length).toBe(asked)
    expect(t.model.checks).toEqual([])
    expect(engine!.parts.store.getTask(t.taskId)!.costUsd).toBe(cost)
    t.go()
    await idle(t.taskId)
    // Each went through the permission layer: the activity log has it as a tool's step.
    const activity = (await call(engine!, 'GET', `/v1/tasks/${t.taskId}`)).body.activity as {
      kind: string
      tool: string | null
    }[]
    const steps = (tool: string): number =>
      activity.filter((a) => a.kind === 'tool' && a.tool === tool).length
    expect(steps('computer_scroll')).toBe(1)
    expect(steps('computer_key')).toBe(3)
    // The conversation keeps what was said and what it did.
    const messages = engine!.parts.store.listMessages(t.taskId).map((m) => m.message)
    expect(
      messages.filter((m) => m.role === 'user').map((m) => (m as { text: string }).text)
    ).toEqual(['Tidy', 'scroll down', 'next tab', 'again', 'go back'])
    const scroll = toolOutputs(t.taskId).find((m) => m.name === 'computer_scroll')!
    expect(scroll.output).toMatch(/The user asked for this directly\. It ran without a model call/)
  })

  it('never presses a final step, whatever is in front and whatever has the focus', async () => {
    const t = await working()
    // A button that deletes has the focus, in a window with final steps in it.
    t.computer.focused = t.computer.windows[0].controls.find((c) => c.name === 'Delete note')!
    for (const said of ['scroll down', 'scroll up', 'next tab', 'previous tab', 'go back', 'again'])
      expect((await say(t.taskId, said)).status, said).toBe(200)
    await until(() => t.computer.actions.length === 6, 10_000)
    expect(t.computer.actions.some((a) => /press|click|enter|space|delete|type/.test(a))).toBe(
      false
    )
    // Words that would press one aren't phrases: they wait for the model, as before.
    for (const said of ['send', 'press enter', 'click Delete note', 'delete', 'submit', 'yes'])
      expect((await say(t.taskId, said)).status, said).toBe(409)
    expect(t.computer.actions).toHaveLength(6)
    expect(engine!.parts.store.listApprovals({ taskId: t.taskId, status: 'pending' })).toEqual([])
    t.go()
    await idle(t.taskId)
  })

  it('goes through the same checks: an app that isn’t the task’s is not opened or used', async () => {
    const t = await working([{ text: 'Done.' }], ['Notes'])
    // A terminal is never used: not opened, and not scrolled or sent keys when it is in front.
    expect((await say(t.taskId, 'open Windows PowerShell')).status).toBe(200)
    t.computer.front = 5
    expect((await say(t.taskId, 'scroll down')).status).toBe(200)
    expect((await say(t.taskId, 'next tab')).status).toBe(200)
    // Mail isn't on the plan and the user is working in it: a key isn't sent to it, and it
    // isn't pushed aside for the task's window either (decisions §91.6).
    t.computer.front = 2
    t.computer.usedByUser = 2
    expect((await say(t.taskId, 'go back')).status).toBe(200)
    t.go()
    await idle(t.taskId)
    expect(t.computer.actions).toEqual([])
    const outputs = toolOutputs(t.taskId).filter((m) => m.name !== 'computer_plan')
    expect(outputs).toHaveLength(4)
    expect(outputs.every((m) => m.isError)).toBe(true)
  })

  it('opens one of the task’s apps', async () => {
    const t = await working()
    expect((await say(t.taskId, 'open Mail')).status).toBe(200)
    t.go()
    await idle(t.taskId)
    const opened = toolOutputs(t.taskId).find((m) => m.name === 'computer_open_app')!
    expect(opened.isError).toBeUndefined()
    expect(opened.output).toMatch(/Mail/)
    expect(engine!.parts.store.listApprovals({ taskId: t.taskId })).toHaveLength(1)
  })

  it('stops the task on "stop"', async () => {
    const t = await working()
    expect((await say(t.taskId, 'stop')).status).toBe(200)
    t.go()
    await idle(t.taskId)
    expect(engine!.parts.store.getTask(t.taskId)!.status).toBe('stopped')
    expect(t.computer.actions).toEqual([])
    t.go()
  })

  it('is only taken after the plan card', async () => {
    // The plan card is waiting: a phrase is refused like any message to a working task.
    const computer = fakeComputer(someWindows())
    const model = scripted([
      { toolCalls: [{ name: 'computer_plan', input: { plan: 'Tidy', apps: ['Notes'] } }] },
      { text: 'Done.' }
    ])
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Tidy', model: MODEL })
    const taskId = body.task.id as string
    const card = await until(pendingOf(taskId), 10_000)
    expect((await say(taskId, 'scroll down')).status).toBe(409)
    expect((await say(taskId, 'open Notes')).status).toBe(409)
    await call(engine, 'POST', `/v1/approvals/${card.id}`, { answer: 'deny' })
    await idle(taskId)
    expect(computer.actions).toEqual([])
  })

  it('is not taken in Titan chat', async () => {
    // A task that never asked for the desktop: nothing is a phrase there.
    let go: () => void = () => undefined
    const gate = new Promise<void>((resolve) => (go = resolve))
    const computer = fakeComputer(someWindows())
    const model = scripted([{ text: 'Hello.' }])
    const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (!String(input).endsWith('/models')) await gate
      return model.fetch(input, init)
    }) as typeof globalThis.fetch
    engine = await testEngine({ fetch, folder: tempFolder(), computer: computer.host })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Hi', model: MODEL })
    const chat = body.task.id as string
    for (const said of ['scroll down', 'next tab', 'again', 'open Notes'])
      expect((await say(chat, said)).status, said).toBe(409)
    go()
    await idle(chat)
    expect(computer.actions).toEqual([])
    expect(computer.commands).toEqual([])
  })

  it('is not taken from a paired device', async () => {
    const t = await working()
    const remote = await call(engine!, 'POST', `/v1/remote-messages/${t.taskId}`, {
      text: 'scroll down'
    })
    expect(remote.status).toBe(409)
    expect(t.computer.actions).toEqual([])
    t.go()
    await idle(t.taskId)
  })

  it('has nothing to repeat before a first phrase, and takes none once the task ended', async () => {
    const t = await working([{ text: 'Done.' }, { text: 'Which window?' }])
    expect((await say(t.taskId, 'again')).status).toBe(409)
    t.go()
    await idle(t.taskId)
    // The run ended: "scroll down" is now an ordinary message, which the model answers.
    const asked = t.model.requests.length
    expect((await say(t.taskId, 'scroll down')).status).toBe(200)
    await until(() => t.model.requests.length > asked, 10_000)
    await idle(t.taskId)
    expect(t.computer.actions).toEqual([])
  })
})
