// Instant phrases (decisions §90.8): inside a running computer-use task, after its plan
// card, a short list of messages runs with no model call. Each goes through the permission
// layer: a phrase that presses or clicks (decisions §100.10) still asks before paying,
// ordering or deleting, like any step.
import { afterEach, describe, expect, it } from 'vitest'
import {
  littleMore,
  matchPhrase,
  MORE_WITHIN_MS,
  PHRASE_KEYS
} from '../src/shared/computer-phrases'
import { readOpenTarget } from '../src/shared/open-target'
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
      'Open the Notes app': { name: 'computer_open_app', input: { app: 'Notes' } },
      // Decisions §100.10.
      'zoom in': { name: 'computer_key', input: { keys: 'ctrl+plus' } },
      'Zoom out': { name: 'computer_key', input: { keys: 'ctrl+minus' } },
      'press enter': { name: 'computer_key', input: { keys: 'enter' } },
      'press ctrl+s': { name: 'computer_key', input: { keys: 'ctrl+s' } },
      'hit the F5 key': { name: 'computer_key', input: { keys: 'f5' } },
      click: { name: 'computer_click', input: { pointer: true } },
      'click here': { name: 'computer_click', input: { pointer: true } },
      'double click': { name: 'computer_click', input: { pointer: true, clicks: 2 } },
      'right-click it': { name: 'computer_click', input: { pointer: true, button: 'right' } },
      'type "Dear Ana,"': { name: 'computer_type', input: { text: 'Dear Ana,' } },
      'open example.com': { name: 'computer_open_app', input: { app: 'https://example.com' } },
      'open https://example.com/invoices?id=4': {
        name: 'computer_open_app',
        input: { app: 'https://example.com/invoices?id=4' }
      },
      'open mailto:ana@example.com?subject=Hi': {
        name: 'computer_open_app',
        input: { app: 'mailto:ana@example.com?subject=Hi' }
      },
      'open "C:\\Users\\Ana\\Documents"': {
        name: 'computer_open_app',
        input: { app: 'C:\\Users\\Ana\\Documents' }
      }
    }
    for (const [said, expected] of Object.entries(calls))
      expect(matchPhrase(said), said).toEqual({ kind: 'call', call: expected })
    expect(matchPhrase('again')).toEqual({ kind: 'again' })
    expect(matchPhrase('once more')).toEqual({ kind: 'again' })
    expect(matchPhrase('stop')).toEqual({ kind: 'stop' })
    expect(matchPhrase('Stop!')).toEqual({ kind: 'stop' })
    expect(matchPhrase('a little more')).toEqual({ kind: 'more' })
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
      'press win+r',
      'press the Windows key',
      'press f13',
      'press enter and send',
      'click Send',
      'type hello',
      'type "unclosed',
      'open https://example.com/a b',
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

  it('has no fixed key that could press a final step: those come only from the user’s words', () => {
    // Enter and Space press the focused button; Delete, Ctrl+Enter, Alt+S and Ctrl+P act.
    for (const keys of PHRASE_KEYS) {
      expect(keys).not.toMatch(/enter|space|delete|\bp\b|\bs\b|return|win/)
      expect(FINAL_STEP.test(keys)).toBe(false)
    }
    // Pressing or clicking is a step like the model's: the checks of every step decide.
    for (const said of ['scroll down', 'next tab', 'zoom in', 'go back', 'open Mail']) {
      const phrase = matchPhrase(said)
      if (phrase?.kind !== 'call') throw new Error(said)
      if (phrase.call.name === 'computer_key')
        expect(PHRASE_KEYS).toContain(phrase.call.input['keys'])
      else expect(['computer_scroll', 'computer_open_app']).toContain(phrase.call.name)
    }
  })

  it('"a little more" is half the last scroll, and only within 15 seconds of it', () => {
    const last = { input: { direction: 'down', amount: 6 }, at: 1_000 }
    expect(littleMore(last, 1_000 + MORE_WITHIN_MS)).toEqual({
      name: 'computer_scroll',
      input: { direction: 'down', amount: 3 }
    })
    expect(littleMore({ input: { direction: 'up', amount: 3 }, at: 0 }, 5)).toEqual({
      name: 'computer_scroll',
      input: { direction: 'up', amount: 2 }
    })
    expect(littleMore({ input: { direction: 'up' }, at: 0 }, 5)?.input['amount']).toBe(2)
    expect(littleMore(last, 1_001 + MORE_WITHIN_MS)).toBeNull()
    expect(littleMore(null, 0)).toBeNull()
  })

  it('opens a web address, a mail draft or a folder, and nothing else', () => {
    expect(readOpenTarget('example.com')).toEqual({
      kind: 'web',
      url: 'https://example.com',
      host: 'example.com'
    })
    expect(readOpenTarget('shop.example.co.uk/cart')).toMatchObject({
      kind: 'web',
      url: 'https://shop.example.co.uk/cart'
    })
    expect(readOpenTarget('http://localhost:3000')).toMatchObject({ kind: 'web' })
    // A file's name isn't a web address.
    expect(readOpenTarget('notes.md').kind).toBe('app')
    expect(readOpenTarget('report.py').kind).toBe('app')
    // A mail draft: one address, a subject and a body; never a copy to anyone, never sent.
    expect(readOpenTarget('mailto:ana@example.com?subject=Hi&body=See%20you')).toMatchObject({
      kind: 'mail',
      to: 'ana@example.com'
    })
    for (const draft of [
      'mailto:ana@example.com?cc=boss@example.com',
      'mailto:ana@example.com?bcc=x@example.com&subject=Hi',
      'mailto:ana@example.com,bob@example.com',
      'mailto:ana@example.com?attach=C:\\secret.txt'
    ])
      expect(readOpenTarget(draft).kind, draft).toBe('refused')
    // Anything that would run, or reach another machine's files, is refused.
    for (const other of [
      'javascript:alert(1)',
      'file:///C:/Windows/System32/cmd.exe',
      'ms-settings:privacy',
      'search-ms:query=password',
      '\\\\server\\share',
      'x'.repeat(700)
    ])
      expect(readOpenTarget(other).kind, other).toBe('refused')
    expect(readOpenTarget('C:\\Users\\Ana\\Documents')).toEqual({
      kind: 'folder',
      path: 'C:\\Users\\Ana\\Documents'
    })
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

  it('never presses a final step on its own, whatever is in front and whatever has the focus', async () => {
    const t = await working()
    // A button that deletes has the focus, in a window with final steps in it.
    t.computer.focused = t.computer.windows[0].controls.find((c) => c.name === 'Delete note')!
    for (const said of ['scroll down', 'scroll up', 'next tab', 'previous tab', 'go back', 'again'])
      expect((await say(t.taskId, said)).status, said).toBe(200)
    await until(() => t.computer.actions.length === 6, 10_000)
    expect(t.computer.actions.some((a) => /press|click|enter|space|delete|type/.test(a))).toBe(
      false
    )
    // Words that name a final step aren't phrases: nothing runs for them. They are told to
    // the model before its next step (decisions §105.12), three at most at a time.
    for (const said of ['send', 'click Delete note', 'delete'])
      expect((await say(t.taskId, said)).status, said).toBe(200)
    for (const said of ['submit', 'yes']) expect((await say(t.taskId, said)).status, said).toBe(409)
    expect(t.computer.actions).toHaveLength(6)
    expect(engine!.parts.store.listApprovals({ taskId: t.taskId, status: 'pending' })).toEqual([])
    t.go()
    await idle(t.taskId)
  })

  it('"press enter" on a delete button asks first, like any step (decisions §100.10)', async () => {
    const t = await working()
    t.computer.focused = t.computer.windows[0].controls.find((c) => c.name === 'Delete note')!
    expect((await say(t.taskId, 'press enter')).status).toBe(200)
    const card = await until(pendingOf(t.taskId), 10_000)
    expect(card.summary).toMatch(/Delete note/)
    expect(t.computer.actions).toEqual([])
    await call(engine!, 'POST', `/v1/approvals/${card.id}`, { answer: 'deny' })
    t.go()
    await idle(t.taskId)
    expect(t.computer.actions).toEqual([])
  })

  it('"click" where the pointer is on a delete button asks first (decisions §100.10)', async () => {
    const t = await working()
    // The pointer rests on Delete note.
    t.computer.pointerAt = { x: 150, y: 20 }
    expect((await say(t.taskId, 'click')).status).toBe(200)
    const card = await until(pendingOf(t.taskId), 10_000)
    expect(card.summary).toMatch(/Delete note/)
    await call(engine!, 'POST', `/v1/approvals/${card.id}`, { answer: 'deny' })
    t.go()
    await idle(t.taskId)
    expect(t.computer.actions).toEqual([])
  })

  it('"click" where the pointer is, and "type", run with no model call', async () => {
    const t = await working()
    t.computer.pointerAt = { x: 400, y: 300 }
    expect((await say(t.taskId, 'click')).status).toBe(200)
    expect((await say(t.taskId, 'type "Dear Ana,"')).status).toBe(200)
    await until(() => t.computer.actions.length === 2, 10_000)
    expect(t.computer.actions).toEqual(['click 400,300', 'type Dear Ana,'])
    t.go()
    await idle(t.taskId)
  })

  it('"a little more" scrolls half the last scroll, only right after it', async () => {
    const t = await working()
    // Nothing scrolled yet: not a phrase now, so it waits for the model.
    expect((await say(t.taskId, 'a little more')).status).toBe(409)
    expect((await say(t.taskId, 'scroll down 6')).status).toBe(200)
    expect((await say(t.taskId, 'a little more')).status).toBe(200)
    await until(() => t.computer.actions.length === 2, 10_000)
    t.go()
    await idle(t.taskId)
    const inputs = engine!.parts.store
      .listMessages(t.taskId)
      .flatMap((m) => (m.message.role === 'assistant' ? (m.message.toolCalls ?? []) : []))
      .filter((c) => c.name === 'computer_scroll')
      .map((c) => c.input['amount'])
    expect(inputs).toEqual([6, 3])
  })

  it('a mail draft is opened, never sent', async () => {
    const t = await working()
    expect(
      (await say(t.taskId, 'open mailto:ana@example.com?subject=Hello&body=See%20you')).status
    ).toBe(200)
    t.go()
    await idle(t.taskId)
    const opened = toolOutputs(t.taskId).find((m) => m.name === 'computer_open_app')!
    expect(opened.output).toMatch(/draft/)
    expect(opened.output).toMatch(/nothing was sent/i)
    // The draft was opened, and no key or click went anywhere after: nothing pressed Send.
    expect(t.computer.actions).toEqual([
      'open-address mailto:ana@example.com?subject=Hello&body=See%20you'
    ])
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
    const outputs = toolOutputs(t.taskId).filter(
      (m) => m.name !== 'computer_plan' && m.name !== 'computer_look'
    )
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

  it('a typed message that isn’t a phrase is told to the model before its next step (decisions §105.12)', async () => {
    // The model would have ended the task; what the user typed meanwhile is answered first.
    const t = await working([{ text: 'The notes are tidy.' }, { text: 'Done in Mail instead.' }])
    const asked = t.model.requests.length
    expect((await say(t.taskId, 'Use the Mail window instead')).status).toBe(200)
    // No model call and no action by itself.
    expect(t.model.requests.length).toBe(asked)
    expect(t.computer.actions).toEqual([])
    // Too long, or a fourth while three wait: refused as before.
    expect((await say(t.taskId, 'x'.repeat(2001))).status).toBe(409)
    t.go()
    await idle(t.taskId)
    expect(engine!.parts.store.getTask(t.taskId)!.status).toBe('done')
    const messages = engine!.parts.store.listMessages(t.taskId).map((m) => m.message)
    expect(
      messages
        .filter((m) => m.role === 'user' || (m.role === 'assistant' && !m.toolCalls?.length))
        .map((m) => (m as { text: string }).text)
    ).toEqual([
      'Tidy',
      'The notes are tidy.',
      'Use the Mail window instead',
      'Done in Mail instead.'
    ])
    // The request that was waiting, and one more with the user's words as a message of theirs.
    expect(t.model.requests.length).toBe(asked + 2)
    expect(JSON.stringify(t.model.requests.at(-1))).toContain('Use the Mail window instead')
    const activity = (await call(engine!, 'GET', `/v1/tasks/${t.taskId}`)).body.activity as {
      summary: string
    }[]
    expect(
      activity.some((a) =>
        /You added while it worked: “Use the Mail window instead”/.test(a.summary)
      )
    ).toBe(true)
  })

  it('a typed message is not taken before the plan card, in Titan chat, or from a paired device', async () => {
    const t = await working()
    const remote = await call(engine!, 'POST', `/v1/remote-messages/${t.taskId}`, {
      text: 'Use the Mail window instead'
    })
    expect(remote.status).toBe(409)
    t.go()
    await idle(t.taskId)
    const messages = engine!.parts.store.listMessages(t.taskId).map((m) => m.message)
    expect(JSON.stringify(messages)).not.toContain('Use the Mail window instead')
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
    expect((await say(taskId, 'Use the Mail window instead')).status).toBe(409)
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
    for (const said of ['scroll down', 'next tab', 'again', 'open Notes', 'Use Mail instead'])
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
