// The owner's two additions to faster computer use (decisions §90.13):
//
//   - the plan card's "Don't ask for final steps in this task", ticked only at the laptop,
//     which lets sending, publishing, posting and submitting through for that task and
//     nothing else;
//   - Settings → Computer use → "Go on after I say yes".
//
// Most of this file is about what still asks or is refused.
import { afterEach, describe, expect, it } from 'vitest'
import { finalKinds, FINAL_STEP, passesUnasked, UNASKED_KINDS } from '../src/engine/lib/final-step'
import { PermissionError } from '../src/engine/lib/folders'
import { checkRecording, isAiReplay } from '../src/engine/lib/automation/recorder'
import { NO_SETTINGS, readSettings } from '../src/engine/lib/computer/levels'
import { checkChange } from '../src/engine/lib/computer/settings'
import {
  createComputerHost,
  UNASKED_FINAL_LABEL,
  type CardAnswer,
  type ComputerAccess
} from '../src/engine/lib/computer/service'
import { builtInTools } from '../src/engine/tools'
import { RemoteCommands } from '../src/main/lib/remote-commands'
import { REMOTE_COMMAND_TYPES } from '../src/shared/remote-protocol'
import { fakeComputer, someWindows, type FakeComputer, type FakeWindow } from './fakes'
import { call, MODEL, scripted, tempFolder, testEngine, until, type TestEngine } from './helpers'

/** Notes, and a shop's mail window with every kind of final step in it. */
function windows(): FakeWindow[] {
  const all = someWindows()
  const mail = all[1]
  mail.controls = [
    { type: 'Edit', name: 'To', rect: [800, 100, 400, 40] },
    { type: 'Button', name: 'Send', rect: [800, 0, 100, 40] },
    { type: 'Button', name: 'Publish', rect: [900, 0, 100, 40] },
    { type: 'Button', name: 'Post reply', rect: [1000, 0, 100, 40] },
    { type: 'Button', name: 'Sign up', rect: [1100, 0, 100, 40] },
    { type: 'Button', name: 'Pay now', rect: [1200, 0, 100, 40] },
    { type: 'Button', name: 'Place order', rect: [1300, 0, 100, 40] },
    { type: 'Button', name: 'Delete', rect: [1400, 0, 100, 40] },
    { type: 'Button', name: 'Send payment', rect: [1500, 0, 100, 40] },
    { type: 'Button', name: '', rect: [800, 200, 100, 40] },
    { type: 'Button', name: 'Send $50', rect: [900, 200, 100, 40] }
  ]
  return all
}

interface Bench {
  computer: FakeComputer
  access: ComputerAccess
  /** What each card is answered with; an empty queue says no. */
  answers: CardAnswer[]
  asked: string[]
}

function task(computer: FakeComputer, id = 't1'): Bench {
  const answers: CardAnswer[] = []
  const asked: string[] = []
  const access = computer.host.forTask(id, async (summary) => {
    asked.push(summary)
    return answers.shift() ?? false
  })
  return { computer, access, answers, asked }
}

/** A task whose plan for Mail was approved, with the box ticked or not. */
async function inMail(ticked: boolean, computer = fakeComputer(windows())): Promise<Bench> {
  const t = task(computer)
  t.answers.push(ticked ? { yes: true, unaskedFinal: true } : true)
  await t.access.plan('Answer the mail', ['Mail'])
  await t.access.controls('Mail')
  t.asked.length = 0
  return t
}

const refused = async (work: Promise<unknown>): Promise<string> => {
  try {
    await work
  } catch (e) {
    if (e instanceof PermissionError) return e.message
    throw e
  }
  throw new Error('It was not refused.')
}

/** The number a control has in the list that was read. */
const numberOf = (t: Bench, name: string): number =>
  t.computer.windows[1].controls.findIndex((c) => c.name === name) + 1

describe('the final-step words, by kind (decisions §90.13)', () => {
  it('knows what each word is', () => {
    expect(finalKinds('Send')).toEqual(['send'])
    expect(finalKinds('Publish now')).toEqual(['publish'])
    expect(finalKinds('Post')).toEqual(['post'])
    expect(finalKinds('Sign up')).toEqual(['submit'])
    expect(finalKinds('Pay')).toEqual(['pay'])
    expect(finalKinds('Place order')).toEqual(['order'])
    expect(finalKinds('Delete')).toEqual(['delete'])
    expect(finalKinds('Send and delete')).toEqual(['send', 'delete'])
    expect(finalKinds('Save')).toEqual([])
    // The four the box covers, and never the other three.
    expect(UNASKED_KINDS).not.toContain('pay')
    expect(UNASKED_KINDS).not.toContain('order')
    expect(UNASKED_KINDS).not.toContain('delete')
  })

  it('lets only a plain send, publish, post or submit pass unasked', () => {
    for (const name of ['Send', 'Share', 'Publish', 'Go live', 'Post reply', 'Tweet', 'Sign up'])
      expect(passesUnasked(name), name).toBe(true)
    for (const name of [
      'Pay now',
      'Buy',
      'Place order',
      'Checkout',
      'Subscribe',
      'Donate',
      'Transfer',
      'Book now',
      'Delete',
      'Remove account',
      // A word of the four beside money, an order, a deletion or a number: not clear, so it asks.
      'Send payment',
      'Submit payment',
      'Send $50',
      'Send 50',
      'Send money',
      'Post and delete',
      'Share and remove',
      'Send to trash',
      'Publish invoice',
      // Not a final step at all: there is nothing to pass.
      'Save',
      ''
    ])
      expect(passesUnasked(name), name).toBe(false)
    // Every name that passes is still a final step for everyone who didn't tick the box.
    expect(FINAL_STEP.test('Send')).toBe(true)
  })
})

describe("the plan card's box, once ticked at the laptop (decisions §90.13)", () => {
  it('lets a control that sends, publishes, posts or submits go through, and marks the step', async () => {
    const t = await inMail(true)
    expect(t.access.unaskedFinal()).toBe(true)
    for (const name of ['Send', 'Publish', 'Post reply', 'Sign up']) {
      const done = await t.access.click({ control: numberOf(t, name) })
      expect(done.text).toBe(`Clicked "${name}" in Mail`)
      // The step is marked for the activity log, once.
      expect(t.access.takeUnasked()).toBe(`"${name}" in Mail`)
      expect(t.access.takeUnasked()).toBeNull()
    }
    expect(t.asked).toEqual([])
    expect(t.computer.actions).toEqual([
      'press Send (not asked)',
      'press Publish (not asked)',
      'press Post reply (not asked)',
      'press Sign up (not asked)'
    ])
    // A click at a point is judged the same way, by the control's own name.
    await t.access.click({ x: 425, y: 10 })
    expect(t.asked).toEqual([])
    expect(t.access.takeUnasked()).toBe('"Send" in Mail')
  })

  it('still asks for a control that pays, orders or deletes', async () => {
    const t = await inMail(true)
    for (const name of ['Pay now', 'Place order', 'Delete', 'Send payment', 'Send $50']) {
      const why = await refused(t.access.click({ control: numberOf(t, name) }))
      expect(why, name).toMatch(/didn't approve/)
      expect(t.access.takeUnasked()).toBeNull()
    }
    expect(t.asked).toHaveLength(5)
    expect(t.asked[0]).toMatch(/Click "Pay now" in Mail\? This is a final step/)
    expect(t.computer.actions).toEqual([])
    // A yes is for that click only, as before.
    t.answers.push(true)
    await t.access.click({ control: numberOf(t, 'Delete') })
    expect(t.computer.actions).toEqual(['press Delete'])
    expect(await refused(t.access.click({ control: numberOf(t, 'Delete') }))).toMatch(
      /didn't approve/
    )
  })

  it('still asks for a control whose name can’t be read', async () => {
    const t = await inMail(true)
    const unnamed = t.computer.windows[1].controls.findIndex((c) => c.name === '') + 1
    expect(await refused(t.access.click({ control: unnamed }))).toMatch(/didn't approve that click/)
    expect(t.asked[0]).toMatch(/can't read the name of/)
    expect(t.computer.actions).toEqual([])
  })

  it('still asks before an app that was not on the plan, and never uses a Never app', async () => {
    const t = await inMail(true)
    // Notes wasn't on the plan: its card comes first, whatever the button is called.
    expect(await refused(t.access.click({ x: 25, y: 10 }))).toMatch(/didn't allow Notes/)
    expect(t.asked[0]).toMatch(/Let Titan also use Notes in this task\? Notes wasn't on the plan/)
    // A terminal stays off limits.
    expect(await refused(t.access.click({ x: 450, y: 350 }))).toMatch(/never used/)
    expect(t.computer.actions).toEqual([])
  })

  it('counts a shortcut as the step it acts like, and asks when that isn’t clear', async () => {
    const t = await inMail(true)
    t.computer.front = 2
    const to = t.computer.windows[1].controls[0]
    t.computer.focused = to
    // The window has buttons that pay, order and delete: what Ctrl+Enter would press isn't clear.
    expect(await refused(t.access.key('ctrl+enter'))).toMatch(/didn't approve that key/)
    // Printing and deleting are never among the four.
    expect(await refused(t.access.key('ctrl+p'))).toMatch(/didn't approve that key/)
    expect(await refused(t.access.key('shift+delete'))).toMatch(/didn't approve that key/)
    t.computer.focused = t.computer.windows[1].controls[1]
    expect(await refused(t.access.key('delete'))).toMatch(/didn't approve that key/)
    expect(t.asked).toHaveLength(4)
    expect(t.computer.actions).toEqual([])
    // Enter or Space on a focused button goes by that button's own name.
    t.asked.length = 0
    await t.access.key('enter')
    expect(t.access.takeUnasked()).toBe('"Send" in Mail')
    t.computer.focused = t.computer.windows[1].controls.find((c) => c.name === 'Pay now')!
    expect(await refused(t.access.key('space'))).toMatch(/didn't approve that key/)
    t.computer.focused = t.computer.windows[1].controls.find((c) => c.name === '')!
    expect(await refused(t.access.key('enter'))).toMatch(/didn't approve that key/)
    expect(t.asked).toHaveLength(2)
    expect(t.computer.actions).toEqual(['key enter'])
  })

  it('lets a send shortcut through in a window where nothing pays, orders or deletes', async () => {
    const all = windows()
    all[1].controls = all[1].controls.filter((c) => ['To', 'Send', 'Publish'].includes(c.name))
    const t = await inMail(true, fakeComputer(all))
    t.computer.front = 2
    t.computer.focused = t.computer.windows[1].controls[0]
    await t.access.key('ctrl+enter')
    expect(t.access.takeUnasked()).toBe('ctrl+enter in Mail')
    // Enter in a field beside a button that sends: the button's kind decides.
    await t.access.key('enter')
    expect(t.access.takeUnasked()).toBe('Enter beside "Send" in Mail')
    expect(t.asked).toEqual([])
    expect(t.computer.actions).toEqual(['key ctrl+enter', 'key enter'])
  })

  it('still asks before dropping something onto a final-step control', async () => {
    const t = await inMail(true)
    expect(await refused(t.access.drag({ x: 500, y: 60 }, { x: 425, y: 10 }))).toMatch(
      /didn't approve "Send"/
    )
    expect(t.asked[0]).toMatch(/Drop onto "Send"/)
  })

  it('changes nothing when it isn’t ticked', async () => {
    const t = await inMail(false)
    expect(t.access.unaskedFinal()).toBe(false)
    expect(await refused(t.access.click({ control: numberOf(t, 'Send') }))).toMatch(
      /didn't approve "Send"/
    )
    t.computer.front = 2
    t.computer.focused = t.computer.windows[1].controls[1]
    expect(await refused(t.access.key('enter'))).toMatch(/didn't approve that key/)
    expect(t.asked).toHaveLength(2)
    expect(t.computer.actions).toEqual([])
  })

  it('lasts for that task only: the next plan, and the next task, ask again', async () => {
    const t = await inMail(true)
    await t.access.click({ control: numberOf(t, 'Send') })
    expect(t.asked).toEqual([])
    // The task ended. Its next plan card has its own box, not ticked.
    await t.computer.host.release('t1')
    expect(t.access.unaskedFinal()).toBe(false)
    t.answers.push(true)
    await t.access.plan('Answer more mail', ['Mail'])
    await t.access.controls('Mail')
    expect(await refused(t.access.click({ control: numberOf(t, 'Send') }))).toMatch(
      /didn't approve "Send"/
    )
    // Another task never inherits it.
    await t.computer.host.release('t1')
    const other = task(t.computer, 't2')
    other.answers.push(true)
    await other.access.plan('Something else', ['Mail'])
    await other.access.controls('Mail')
    expect(other.access.unaskedFinal()).toBe(false)
    expect(await refused(other.access.click({ control: numberOf(t, 'Send') }))).toMatch(
      /didn't approve "Send"/
    )
    expect(t.computer.actions).toEqual(['press Send (not asked)'])
  })

  it('is not taken from a card other than the plan', async () => {
    // A card that isn't the plan answers with the box set: it counts as a plain yes or no.
    const t = await inMail(false)
    t.answers.push({ yes: true, unaskedFinal: true })
    await t.access.click({ control: numberOf(t, 'Send') })
    expect(t.access.unaskedFinal()).toBe(false)
    expect(await refused(t.access.click({ control: numberOf(t, 'Send') }))).toMatch(
      /didn't approve "Send"/
    )
  })

  it('is checked again by the helper: only the four kinds pass there too', async () => {
    const t = await inMail(true)
    const target = (name: string): Record<string, unknown> => ({
      hwnd: 2,
      target: { name, kind: 'Button', index: numberOf(t, name) - 2, password: false }
    })
    // The helper refuses a name that pays, orders or deletes even when told the box is ticked.
    for (const name of ['Pay now', 'Place order', 'Delete', 'Send payment'])
      await expect(
        t.computer.helper.call('control-press', { ...target(name), unasked: true })
      ).rejects.toThrow(/final step.*wasn't asked/)
    // And a send, only when it is told so.
    await expect(t.computer.helper.call('control-press', target('Send'))).rejects.toThrow(
      /wasn't asked/
    )
    await t.computer.helper.call('control-press', { ...target('Send'), unasked: true })
    expect(t.computer.actions).toEqual(['press Send (not asked)'])
  })

  it('never reaches a recording’s replay: its final steps keep asking', async () => {
    const t = await inMail(true)
    const recording = checkRecording(
      {
        name: 'send-mail',
        title: 'Send mail',
        app: { path: t.computer.windows[1].path, name: 'Mail' },
        steps: [{ action: 'click', target: { name: 'Send', kind: 'Button' } }]
      },
      'you'
    )
    const stopped = await refused(
      t.access.replay(recording, { login: () => null, pause: async () => undefined })
    )
    expect(stopped).toMatch(/didn't approve "Send"/)
    expect(t.asked[0]).toMatch(/Click "Send" in Mail\? This is a final step of the recording/)
    expect(t.computer.actions).toEqual([])
  })

  it('is not offered inside the virtual machine', async () => {
    const computer = fakeComputer(windows())
    computer.host = createComputerHost({
      helper: () => computer.helper,
      problem: () => null,
      settings: () => NO_SETTINGS,
      own: () => [],
      vm: true
    })
    const t = task(computer)
    // No plan card there at all; an answer that sets the box has nothing to set.
    t.answers.push({ yes: true, unaskedFinal: true })
    await t.access.plan('In the virtual machine', [])
    expect(t.asked).toEqual([])
    expect(t.access.unaskedFinal()).toBe(false)
  })
})

describe('who may tick the box (decisions §90.13)', () => {
  let engine: TestEngine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  const plan = { name: 'computer_plan', input: { plan: 'Answer the mail', apps: ['Mail'] } }
  const pendingOf = (taskId: string) => () =>
    engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0]
  const nextCard = (taskId: string, not: string): Promise<{ id: string; summary: string }> =>
    until(() => (pendingOf(taskId)()?.id !== not ? pendingOf(taskId)() : undefined), 10_000)
  const sendThenStop = (): ReturnType<typeof scripted> =>
    scripted([
      { toolCalls: [plan] },
      { toolCalls: [{ name: 'computer_click', input: { x: 425, y: 10 } }] },
      { text: 'Done.' }
    ])

  it('offers it on the plan card, and with it ticked at the laptop a Send goes through, marked', async () => {
    const computer = fakeComputer(windows())
    engine = await testEngine({
      fetch: sendThenStop().fetch,
      folder: tempFolder(),
      computer: computer.host
    })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Answer', model: MODEL })
    const taskId = body.task.id as string
    const card = await until(pendingOf(taskId), 10_000)
    // The card carries the box's words; it is off until the user ticks it.
    expect(card.input).toMatchObject({ finalBox: { label: UNASKED_FINAL_LABEL } })
    expect((card.input as { finalBox: { warning: string } }).finalBox.warning).toMatch(
      /Sending, publishing, posting and submitting will go through without asking.*Paying, ordering and deleting still ask/
    )
    const answered = await call(engine, 'POST', `/v1/approvals/${card.id}`, {
      answer: 'approve',
      unaskedFinal: true
    })
    expect(answered.status).toBe(200)
    await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)
    // No second card: the Send was clicked.
    expect(engine.parts.store.listApprovals({ taskId })).toHaveLength(1)
    expect(computer.actions).toEqual(['click 850,20'])
    const activity = (await call(engine, 'GET', `/v1/tasks/${taskId}`)).body.activity as {
      kind: string
      tool: string | null
      summary: string
      approvedBy: string | null
    }[]
    // The log says the box was ticked, and marks the step that went through because of it.
    expect(
      activity.some((a) => /You ticked "Don't ask for final steps in this task"/.test(a.summary))
    ).toBe(true)
    const click = activity.find((a) => a.kind === 'tool' && a.tool === 'computer_click')!
    expect(click.summary).toMatch(/Clicked "Send" in Mail · a final step, not asked: you ticked/)
    expect(click.approvedBy).toBe('you (ticked on the plan card)')
    // The model is told what the user chose, and what still asks.
    const told = engine.parts.store
      .listMessages(taskId)
      .map((m) => m.message)
      .find((m) => m.role === 'tool' && m.name === 'computer_plan')
    expect(told).toMatchObject({ role: 'tool' })
    expect((told as { output: string }).output).toMatch(/pay, order or delete will still ask/)
  })

  it('can’t be ticked from a paired device: the answer is refused whole and the card waits', async () => {
    const computer = fakeComputer(windows())
    engine = await testEngine({
      fetch: sendThenStop().fetch,
      folder: tempFolder(),
      computer: computer.host
    })
    // A task the paired device started: it may approve the plan after a second factor (§89.6).
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'Answer',
      model: MODEL,
      startedFrom: 'device'
    })
    const taskId = body.task.id as string
    const card = await until(pendingOf(taskId), 10_000)
    for (const more of [{ secondFactor: true }, {}]) {
      const ticked = await call(engine, 'POST', `/v1/remote-approvals/${card.id}`, {
        answer: 'approve',
        unaskedFinal: true,
        ...more
      })
      expect(ticked.status).toBe(403)
    }
    expect(pendingOf(taskId)()?.id).toBe(card.id)
    // Its plain yes still works, and then the Send asks, on the laptop.
    const plain = await call(engine, 'POST', `/v1/remote-approvals/${card.id}`, {
      answer: 'approve',
      secondFactor: true
    })
    expect(plain.status).toBe(200)
    const final = await nextCard(taskId, card.id)
    expect(final.summary).toMatch(/Click "Send" in Mail\? This is a final step/)
    await call(engine, 'POST', `/v1/approvals/${final.id}`, { answer: 'deny' })
    await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)
    expect(computer.actions).toEqual([])
  })

  it('can’t be ticked by a remote command: the command has no such field and sends none', async () => {
    expect(REMOTE_COMMAND_TYPES.some((t) => /computer|setting|final/.test(t))).toBe(false)
    const sent: unknown[] = []
    const commands = new RemoteCommands({
      engine: async (_method, _path, body) => {
        sent.push(body)
        return {} as never
      },
      inboxFolder: () => null,
      notify: () => undefined,
      alertOthers: () => undefined
    })
    const forged = {
      type: 'approval.answer',
      approvalId: 'a1',
      answer: 'approve',
      unaskedFinal: true
    }
    await commands.run(forged as never, 'Phone', { secondFactor: true })
    // What reaches the engine is the answer and the second factor, nothing more.
    expect(sent).toEqual([{ answer: 'approve', secondFactor: true }])
  })

  it('can’t be ticked by an agent: no tool takes it, and asking through the plan does nothing', async () => {
    for (const tool of builtInTools.filter((t) => t.permissions.computer))
      expect(JSON.stringify(tool.params)).not.toMatch(/unasked|final.?step|dont.?ask/i)
    const computer = fakeComputer(windows())
    // The agent asks for it in its plan: the call is refused before any card, since the
    // plan has no such parameter. Its plain plan then shows the card as for anyone.
    const model = scripted([
      { toolCalls: [{ name: 'computer_plan', input: { ...plan.input, unaskedFinal: true } }] },
      { toolCalls: [plan] },
      { toolCalls: [{ name: 'computer_click', input: { x: 425, y: 10 } }] },
      { text: 'Done.' }
    ])
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Answer', model: MODEL })
    const taskId = body.task.id as string
    const card = await until(pendingOf(taskId), 10_000)
    const first = engine.parts.store
      .listMessages(taskId)
      .map((m) => m.message)
      .find((m) => m.role === 'tool')
    expect(first).toMatchObject({ isError: true })
    expect((first as { output: string }).output).toMatch(/"unaskedFinal" is not a parameter/)
    await call(engine, 'POST', `/v1/approvals/${card.id}`, { answer: 'approve' })
    const final = await nextCard(taskId, card.id)
    expect(final.summary).toMatch(/Click "Send" in Mail\? This is a final step/)
    // Nor on any card but the plan: a final step's own card can't carry it.
    const ticked = await call(engine, 'POST', `/v1/approvals/${final.id}`, {
      answer: 'approve',
      unaskedFinal: true
    })
    expect(ticked.status).toBe(403)
    expect(pendingOf(taskId)()?.id).toBe(final.id)
    await call(engine, 'POST', `/v1/approvals/${final.id}`, { answer: 'deny' })
    await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)
    expect(computer.actions).toEqual([])
  })

  it('only counts with a yes: a no with the box ticked is refused', async () => {
    const computer = fakeComputer(windows())
    engine = await testEngine({
      fetch: sendThenStop().fetch,
      folder: tempFolder(),
      computer: computer.host
    })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Answer', model: MODEL })
    const taskId = body.task.id as string
    const card = await until(pendingOf(taskId), 10_000)
    const no = await call(engine, 'POST', `/v1/approvals/${card.id}`, {
      answer: 'deny',
      unaskedFinal: true
    })
    expect(no.status).toBe(403)
    await call(engine, 'POST', `/v1/approvals/${card.id}`, { answer: 'deny' })
    await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)
    expect(computer.actions).toEqual([])
  })

  it('is not offered to a recording replayed with AI: its final steps keep asking', async () => {
    expect(isAiReplay('Replay the recording "Send mail" in the desktop app Mail, with comp')).toBe(
      true
    )
    expect(isAiReplay('Answer the mail')).toBe(false)
    const computer = fakeComputer(windows())
    engine = await testEngine({
      fetch: sendThenStop().fetch,
      folder: tempFolder(),
      computer: computer.host
    })
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'Replay the recording "Send mail" in the desktop app Mail, with computer use.',
      model: MODEL
    })
    const taskId = body.task.id as string
    const card = await until(pendingOf(taskId), 10_000)
    expect(card.input).not.toHaveProperty('finalBox')
    const ticked = await call(engine, 'POST', `/v1/approvals/${card.id}`, {
      answer: 'approve',
      unaskedFinal: true
    })
    expect(ticked.status).toBe(403)
    await call(engine, 'POST', `/v1/approvals/${card.id}`, { answer: 'approve' })
    const final = await nextCard(taskId, card.id)
    expect(final.summary).toMatch(/final step/)
    await call(engine, 'POST', `/v1/approvals/${final.id}`, { answer: 'deny' })
    await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)
    expect(computer.actions).toEqual([])
  })
})

describe('"Go on after I say yes" (decisions §90.13)', () => {
  let engine: TestEngine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  /** A task that reads the controls, then writes three lines: Delete note, a key, Save. */
  async function run(
    goOn: boolean,
    lines: string,
    answers: ('approve' | 'deny')[]
  ): Promise<{ computer: FakeComputer; asked: string[]; last: string }> {
    const computer = fakeComputer(someWindows())
    const model = scripted([
      { toolCalls: [{ name: 'computer_plan', input: { plan: 'Tidy', apps: ['Notes'] } }] },
      { text: 'screenshot\n' },
      { text: lines },
      { text: 'Stopped.' }
    ])
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
    if (goOn)
      expect(
        (await call(engine, 'PUT', '/v1/computer-settings', { action: 'goOn', on: true })).body
          .settings.goOn
      ).toBe(true)
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Tidy', model: MODEL })
    const taskId = body.task.id as string
    const asked: string[] = []
    const queue: ('approve' | 'deny')[] = ['approve', ...answers]
    const seen = new Set<string>()
    let started = false
    await until(async () => {
      const pending = engine!.parts.store
        .listApprovals({ taskId, status: 'pending' })
        .find((a) => !seen.has(a.id))
      if (pending) {
        started = true
        seen.add(pending.id)
        asked.push(pending.summary)
        await call(engine!, 'POST', `/v1/approvals/${pending.id}`, {
          answer: queue.shift() ?? 'deny'
        })
        return false
      }
      return started && !engine!.parts.runtime.isRunning(taskId)
    }, 20_000)
    const tools = engine.parts.store
      .listMessages(taskId)
      .map((m) => m.message)
      .filter((m): m is Extract<typeof m, { role: 'tool' }> => m.role === 'tool')
    return { computer, asked: asked.slice(1), last: tools.at(-1)!.output }
  }

  it('is off by default: a card answered yes stops the rest of the reply', async () => {
    expect(NO_SETTINGS.goOn).toBe(false)
    expect(readSettings({ goOn: 'yes' }).goOn).toBe(false)
    expect(readSettings({ goOn: 1 }).goOn).toBe(false)
    const t = await run(false, 'click #3\nkey ctrl+s\nclick #2\n', ['approve'])
    expect(t.computer.actions).toEqual(['press Delete note'])
    expect(t.last).toMatch(/key ctrl\+s.*not run/)
  })

  it('runs the rest of the reply after a yes when it is on', async () => {
    const t = await run(true, 'click #3\nkey ctrl+s\nclick #2\n', ['approve'])
    expect(t.asked).toHaveLength(1)
    expect(t.computer.actions).toEqual(['press Delete note', 'key ctrl+s', 'press Save'])
    expect(t.last).toMatch(/click #2.*ran/)
  })

  it('still asks for each further final step, and a no still stops the rest', async () => {
    // Two final steps in one reply: each has its own card.
    const t = await run(true, 'click #3\nclick #3\nclick #2\n', ['approve', 'deny'])
    expect(t.asked).toHaveLength(2)
    expect(t.asked[1]).toMatch(/Click "Delete note" in Notes\? This is a final step/)
    expect(t.computer.actions).toEqual(['press Delete note'])
    expect(t.last).toMatch(/click #2.*not run/)
  })

  it('still sends each later line through the permission layer: a refused one stops the turn', async () => {
    // After the approved step comes a line into a password field, which is always refused.
    const t = await run(true, 'click #3\ntype #5 "hunter2"\nclick #2\n', ['approve'])
    expect(t.computer.actions).toEqual(['press Delete note'])
    expect(t.last).toMatch(/click #2.*not run/)
  })

  it('can’t be changed by an agent or remotely: only the laptop’s own window reaches it', async () => {
    // The local API, which is the laptop's own window, checks what it is given.
    expect(checkChange({ action: 'goOn', on: true })).toEqual({ action: 'goOn', on: true })
    expect(() => checkChange({ action: 'goOn', on: 'yes' })).toThrow(/on or off/)
    expect(() => checkChange({ action: 'goOn' })).toThrow(/on or off/)
    // No tool writes Settings → Computer use, whatever an agent calls it.
    expect(builtInTools.some((t) => /setting|go.?on/i.test(t.name) && t.permissions.computer)).toBe(
      false
    )
    for (const tool of builtInTools.filter((t) => t.permissions.computer))
      expect(JSON.stringify(tool.params)).not.toMatch(/goOn|go_on/i)
    const computer = fakeComputer(someWindows())
    const model = scripted([
      { toolCalls: [{ name: 'computer_settings', input: { action: 'goOn', on: true } }] },
      { toolCalls: [{ name: 'settings_set', input: { goOn: true } }] },
      { text: 'Done.' }
    ])
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Switch it on', model: MODEL })
    await until(() => !engine!.parts.runtime.isRunning(body.task.id), 20_000)
    const outputs = engine.parts.store
      .listMessages(body.task.id)
      .map((m) => m.message)
      .filter((m): m is Extract<typeof m, { role: 'tool' }> => m.role === 'tool')
    expect(outputs).toHaveLength(2)
    expect(outputs.every((m) => m.isError)).toBe(true)
    expect((await call(engine, 'GET', '/v1/computer-settings')).body.settings.goOn).toBe(false)
    // A paired phone or browser, or a chat: there is no such command, and nothing reaches the engine.
    expect(REMOTE_COMMAND_TYPES.some((t) => /computer|setting/.test(t))).toBe(false)
    const asked: string[] = []
    const commands = new RemoteCommands({
      engine: async (method, path) => {
        asked.push(`${method} ${path}`)
        throw new Error('not asked')
      },
      inboxFolder: () => null,
      notify: () => undefined,
      alertOthers: () => undefined
    })
    const forged = { type: 'computer.settings', action: 'goOn', on: true }
    const result = await commands.run(forged as never, 'Phone', { secondFactor: true })
    expect(result?.ok ?? false).toBe(false)
    expect(asked).toEqual([])
  })
})
