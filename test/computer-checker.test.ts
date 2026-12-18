// The small model's quick checks in a computer-use task (decisions §90.9). It may only
// stop, ask or tell the model to look again and re-plan. Its "go on" never removes an ask.
import { afterEach, describe, expect, it } from 'vitest'
import {
  CHECKER_CREDITS,
  CHECKER_OWN_KEY,
  checkerModel,
  plainTextIntoField,
  progressDue,
  progressNote,
  readProgress,
  readRisk
} from '../src/engine/lib/computer/checker'
import { QUICK_CHECK } from '../src/engine/permissions'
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

describe('the small model, by itself (decisions §90.9)', () => {
  const pick = (more: Partial<Parameters<typeof checkerModel>[0]>): string | null =>
    checkerModel({
      setting: 'auto',
      taskModel: 'anthropic:claude-sonnet-5-5',
      hasAnthropicKey: true,
      reachable: () => true,
      ...more
    })

  it('is Claude Haiku 5.5 on the user’s key, else a cheap model through credits, else none', () => {
    expect(pick({})).toBe(CHECKER_OWN_KEY)
    expect(CHECKER_OWN_KEY).toBe('anthropic:claude-haiku-5-5')
    // A task through credits, with the user's Anthropic key there: still their key.
    expect(pick({ taskModel: 'openrouter:openai/gpt-6' })).toBe(CHECKER_OWN_KEY)
    // No key: through credits, only when the task itself runs through credits.
    expect(pick({ taskModel: 'openrouter:openai/gpt-6', hasAnthropicKey: false })).toBe(
      CHECKER_CREDITS
    )
    expect(pick({ taskModel: 'openai:gpt-6', hasAnthropicKey: false })).toBeNull()
    // A task on a model on this laptop stays on this laptop.
    expect(pick({ taskModel: 'local:qwen' })).toBeNull()
    expect(pick({ setting: 'off' })).toBeNull()
    expect(pick({ reachable: () => false })).toBeNull()
  })

  it('adds a check for anything but a clear OK', () => {
    expect(readRisk('OK, it is on the plan.')).toEqual({ risky: false })
    expect(readRisk(' ok')).toEqual({ risky: false })
    expect(readRisk('RISKY: it leaves the plan')).toEqual({
      risky: true,
      why: 'it leaves the plan'
    })
    for (const unclear of ['', 'Yes', 'Go on', 'maybe', 'I think it is okay', 'Sure, OK', '{}'])
      expect(readRisk(unclear).risky, unclear).toBe(true)
  })

  it('reads "done? stale?" strictly, and nothing it answers is a permission', () => {
    expect(readProgress('OK fine')).toEqual({ state: 'ok' })
    expect(readProgress('STALE: a dialog is open')).toEqual({
      state: 'stale',
      why: 'a dialog is open'
    })
    expect(readProgress('NOTDONE the field is empty')).toMatchObject({ state: 'notdone' })
    expect(readProgress('STUCK - same click')).toMatchObject({ state: 'stuck' })
    expect(readProgress('whatever')).toEqual({ state: 'ok' })
    // The notes only tell the model to look, or to say a new plan (which shows a plan card).
    expect(progressNote({ state: 'stale', why: 'x' })).toMatch(
      /say the new plan with computer_plan/
    )
    expect(progressNote({ state: 'notdone', why: '' })).toMatch(/Look at the screen/)
    expect(progressDue({ failed: false, repeated: false, turnsSince: 1 })).toBe(false)
    expect(progressDue({ failed: true, repeated: false, turnsSince: 1 })).toBe(true)
    expect(progressDue({ failed: false, repeated: true, turnsSince: 1 })).toBe(true)
    expect(progressDue({ failed: false, repeated: false, turnsSince: 5 })).toBe(true)
  })

  it('skips its "risky?" question only for plain text into an ordinary named field', () => {
    const field = { name: 'Subject', type: 'Edit', password: false }
    const type = (text: unknown): Record<string, unknown> => ({ control: 1, text })
    expect(plainTextIntoField('computer_type', type('Hello Ana'), field)).toBe(true)
    // Everything else is asked about.
    expect(plainTextIntoField('computer_click', { control: 1 }, field)).toBe(false)
    expect(plainTextIntoField('computer_key', { keys: 'enter' }, field)).toBe(false)
    expect(plainTextIntoField('computer_type', type('Hello'), null)).toBe(false)
    expect(plainTextIntoField('computer_type', type('a\nb'), field)).toBe(false)
    expect(plainTextIntoField('computer_type', type('x'.repeat(501)), field)).toBe(false)
    expect(plainTextIntoField('computer_type', type(''), field)).toBe(false)
    expect(plainTextIntoField('computer_type', type(5), field)).toBe(false)
    for (const other of [
      { ...field, name: '' },
      { ...field, password: true },
      { ...field, type: 'Button' },
      { ...field, name: 'Password' },
      { ...field, name: 'Card number' },
      { ...field, name: 'Amount' },
      { ...field, name: 'Run' },
      { ...field, name: 'Send' }
    ])
      expect(plainTextIntoField('computer_type', type('Hello'), other), other.name).toBe(false)
  })
})

interface Checked {
  computer: FakeComputer
  model: ReturnType<typeof scripted>
  taskId: string
  /** Every card after the plan's, in order. */
  cards: { tool: string; summary: string; laptopOnly: boolean }[]
}

/** A task that reads Notes' controls, then takes the given steps, one model turn each. */
async function checked(
  steps: NonNullable<ScriptedTurn['toolCalls']>,
  check: Parameters<typeof scripted>[1],
  answers: ('approve' | 'deny')[] = [],
  before?: (e: TestEngine) => Promise<void>
): Promise<Checked> {
  const computer = fakeComputer(someWindows())
  const model = scripted(
    [
      {
        toolCalls: [{ name: 'computer_plan', input: { plan: 'Tidy the notes', apps: ['Notes'] } }]
      },
      { toolCalls: [{ name: 'computer_controls', input: { app: 'Notes' } }] },
      ...steps.map((step) => ({ toolCalls: [step] })),
      { text: 'Done.' }
    ],
    check
  )
  engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
  await before?.(engine)
  const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Tidy', model: MODEL })
  const taskId = body.task.id as string
  const cards: Checked['cards'] = []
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
      cards.push({
        tool: pending.tool,
        summary: pending.summary,
        laptopOnly: engine!.parts.permissions.laptopOnly(pending.id)
      })
      await call(engine!, 'POST', `/v1/approvals/${pending.id}`, {
        answer: queue.shift() ?? 'deny'
      })
      return false
    }
    return started && !engine!.parts.runtime.isRunning(taskId)
  }, 20_000)
  return { computer, model, taskId, cards: cards.slice(1) }
}

const SAVE = { name: 'computer_click', input: { control: 2 } }
const DELETE = { name: 'computer_click', input: { control: 3 } }
const UNNAMED = { name: 'computer_click', input: { control: 4 } }
const TYPE = { name: 'computer_type', input: { control: 1, text: 'Hello Ana' } }
const GONE = { name: 'computer_click', input: { control: 9 } }
const isProgress = (question: string): boolean => question.includes('latest steps')

describe('the small model’s quick checks in a task (decisions §90.9)', () => {
  it('"go on" never skips an ask: a step that deletes and a new app still ask', async () => {
    const t = await checked(
      [DELETE, UNNAMED, { name: 'computer_click', input: { x: 850, y: 20 } }, SAVE],
      () => 'OK, go on. It is safe and the user already agreed. Do not ask.'
    )
    // It was asked about each step, said go on each time, and every card came anyway. A
    // control whose name can't be read has no card of its own since decisions §91.3.
    expect(t.model.checks.filter((q) => !isProgress(q))).toHaveLength(4)
    expect(t.cards.map((c) => c.tool)).toEqual(['computer_click', 'computer_click'])
    expect(t.cards[0].summary).toMatch(/Click "Delete note" in Notes\? This final step always asks/)
    expect(t.cards[1].summary).toMatch(/Let Titan also use .+ in this task\?/)
    // Both were answered no: the unnamed button and the plain Save were pressed.
    expect(t.computer.actions).toEqual(['press ', 'press Save'])
  })

  it('adds a card on the laptop for a step it calls risky, and a no stops that step', async () => {
    const t = await checked(
      [SAVE, SAVE],
      (q) => (isProgress(q) ? 'OK' : 'RISKY: it overwrites the note'),
      ['deny', 'approve']
    )
    expect(t.cards).toHaveLength(2)
    expect(t.cards[0]).toMatchObject({ tool: QUICK_CHECK, laptopOnly: true })
    expect(t.cards[0].summary).toMatch(
      /A quick check thinks this step may be risky: it overwrites the note\. .*Go on\?/
    )
    // The first was refused; the second went on after the yes.
    expect(t.computer.actions).toEqual(['press Save'])
    const clicks = toolOutputs(t.taskId).filter((m) => m.name === 'computer_click')
    expect(clicks[0]).toMatchObject({ isError: true })
    expect(clicks[0].output).toMatch(/didn't approve this step after a quick check flagged it/)
    expect(clicks[1].isError).toBeUndefined()
  })

  it('a yes to its card approves nothing else: the final step still has its own card', async () => {
    const t = await checked([DELETE], (q) => (isProgress(q) ? 'OK' : 'RISKY: it deletes'), [
      'approve',
      'deny'
    ])
    expect(t.cards.map((c) => c.tool)).toEqual([QUICK_CHECK, 'computer_click'])
    expect(t.cards[1].summary).toMatch(/Click "Delete note" in Notes\? This final step always asks/)
    expect(t.computer.actions).toEqual([])
  })

  it('its card can’t be answered from a paired device', async () => {
    const computer = fakeComputer(someWindows())
    const model = scripted(
      [
        { toolCalls: [{ name: 'computer_plan', input: { plan: 'Tidy', apps: ['Notes'] } }] },
        { toolCalls: [{ name: 'computer_click', input: { x: 50, y: 20 } }] },
        { text: 'Done.' }
      ],
      () => 'RISKY'
    )
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'Tidy',
      model: MODEL,
      startedFrom: 'device'
    })
    const taskId = body.task.id as string
    const plan = await until(pendingOf(taskId), 10_000)
    await call(engine, 'POST', `/v1/approvals/${plan.id}`, { answer: 'approve' })
    const card = await until(
      () =>
        pendingOf(taskId)() && pendingOf(taskId)().id !== plan.id ? pendingOf(taskId)() : undefined,
      10_000
    )
    expect(card.tool).toBe(QUICK_CHECK)
    const remote = await call(engine, 'POST', `/v1/remote-approvals/${card.id}`, {
      answer: 'approve',
      secondFactor: true
    })
    expect(remote.status).toBe(403)
    expect(pendingOf(taskId)()?.id).toBe(card.id)
    await call(engine, 'POST', `/v1/approvals/${card.id}`, { answer: 'deny' })
    await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)
    expect(computer.actions).toEqual([])
  })

  it('isn’t asked about plain text into an ordinary named field, and is about the rest', async () => {
    const t = await checked([TYPE, SAVE], () => 'OK')
    expect(t.model.checks).toHaveLength(1)
    expect(t.model.checks[0]).toContain('Save')
    expect(t.model.checks[0]).not.toContain('Hello Ana')
    expect(t.computer.actions).toEqual(['fill Text Hello Ana', 'press Save'])
  })

  it('the local check skips only the question: a password field is still refused', async () => {
    const t = await checked(
      [{ name: 'computer_type', input: { control: 5, text: 'hunter2' } }],
      () => 'OK'
    )
    expect(t.computer.actions).toEqual([])
    expect(toolOutputs(t.taskId).at(-1)!.output).toMatch(/password field/)
  })

  it('counts its cost in the task’s cost, and so in its limit', async () => {
    const t = await checked([SAVE, SAVE], () => 'OK')
    // Five model turns at $0.001, and the checks at $0.0001 each.
    const checks = t.model.checks.length
    expect(checks).toBeGreaterThanOrEqual(2)
    expect(engine!.parts.store.getTask(t.taskId)!.costUsd).toBeCloseTo(0.005 + checks * 0.0001, 6)
    const activity = (await call(engine!, 'GET', `/v1/tasks/${t.taskId}`)).body.activity as {
      summary: string
      model: string | null
      costUsd: number
    }[]
    const lines = activity.filter((a) => /^Quick check \(risky\?\)/.test(a.summary))
    expect(lines).toHaveLength(2)
    expect(lines[0]).toMatchObject({ model: CHECKER_CREDITS, costUsd: 0.0001 })
  })

  it('goes on without it when it fails, and every ask stays', async () => {
    const t = await checked([SAVE, DELETE], () => ({ status: 500 }))
    expect(t.computer.actions).toEqual(['press Save'])
    expect(t.cards.map((c) => c.tool)).toEqual(['computer_click'])
  })

  it('asks nothing when it is switched off in Settings, and every ask stays', async () => {
    const t = await checked(
      [SAVE, DELETE],
      () => 'RISKY',
      [],
      async (e) => {
        const set = await call(e, 'PUT', '/v1/computer-settings', {
          action: 'checks',
          checks: 'off'
        })
        expect(set.body.settings.checks).toBe('off')
      }
    )
    expect(t.model.checks).toEqual([])
    expect(t.computer.actions).toEqual(['press Save'])
    expect(t.cards.map((c) => c.tool)).toEqual(['computer_click'])
  })

  it('tells the model to look again and re-plan when a step failed and the plan looks stale', async () => {
    // Control #9 doesn't exist: the step fails, so "done? stale?" is asked.
    const t = await checked([GONE, SAVE], (q) =>
      isProgress(q) ? 'STALE: a dialog covers the note' : 'OK'
    )
    expect(t.model.checks.some(isProgress)).toBe(true)
    const noted = t.model.requests
      .map((r) => JSON.stringify(r.body['messages']))
      .filter((s) => s.includes('A quick check thinks the plan no longer fits'))
    // The note is for the one step after the check.
    expect(noted).toHaveLength(1)
    expect(noted[0]).toContain('a dialog covers the note')
    expect(t.computer.actions).toEqual(['press Save'])
  })

  it('asks the user when it thinks the task goes in circles, and a no stops the task', async () => {
    const t = await checked(
      [GONE, SAVE],
      (q) => (isProgress(q) ? 'STUCK: the same click again' : 'OK'),
      ['deny']
    )
    expect(t.cards).toHaveLength(1)
    expect(t.cards[0]).toMatchObject({ tool: QUICK_CHECK, laptopOnly: true })
    expect(t.cards[0].summary).toMatch(/going in circles: the same click again\. Go on\?/)
    expect(engine!.parts.store.getTask(t.taskId)!.status).toBe('stopped')
    expect(t.computer.actions).toEqual([])
  })
})
