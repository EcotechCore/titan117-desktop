// Show me first (decisions §92.5). On the plan card, Titan plans on the real
// screen and marks where each action would land, and does nothing. That is
// enforced in the engine: while previewing the helper is sent no input at all.
// Then the card comes back with Do it and Cancel, and Do it is the one yes.
import { afterEach, describe, expect, it } from 'vitest'
import { PermissionError } from '../src/engine/lib/folders'
import {
  PREVIEW_COMMANDS,
  PREVIEW_STEPS,
  type ComputerAccess
} from '../src/engine/lib/computer/service'
import type { OverlayMark } from '../src/shared/screen-overlay'
import { fakeComputer, someWindows, type FakeComputer } from './fakes'
import { call, MODEL, scripted, tempFolder, testEngine, until, type TestEngine } from './helpers'

/** Commands that put something into an app, bring it forward, start it or hide it. */
const INPUT =
  /^(click|press|fill|type|key|scroll|drag|activate|launch|open-|hide|restore|bring-|peek|control-|need|own-|replay|bar|watch|frames)/

const sentSince = (computer: FakeComputer, from: number): string[] =>
  computer.sent.slice(from).map((s) => s.cmd)

describe('Show me first through the whole engine (decisions §92.5)', () => {
  let engine: TestEngine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  const plan = { name: 'computer_plan', input: { plan: 'Tidy the note\nSave it', apps: ['Notes'] } }

  type Answer = 'approve' | 'deny' | 'preview'
  type Turn = { text?: string; toolCalls?: { name: string; input: Record<string, unknown> }[] }

  /** Starts a task and answers each card from `answers`; stops when they run out and one waits. */
  async function run(
    turns: Turn[],
    answers: Answer[],
    options: { body?: Record<string, unknown>; setup?: (computer: FakeComputer) => void } = {}
  ): Promise<{
    computer: FakeComputer
    model: ReturnType<typeof scripted>
    taskId: string
    cards: { id: string; summary: string; input: Record<string, unknown>; at: number }[]
    go(more: Answer[]): Promise<void>
  }> {
    const computer = fakeComputer(someWindows())
    computer.background = true
    options.setup?.(computer)
    const model = scripted([{ toolCalls: [plan] }, ...turns])
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'Tidy the note',
      model: MODEL,
      ...options.body
    })
    const taskId = body.task.id as string
    const cards: { id: string; summary: string; input: Record<string, unknown>; at: number }[] = []
    const seen = new Set<string>()
    const go = async (queue: Answer[]): Promise<void> => {
      await until(async () => {
        const pending = engine!.parts.store
          .listApprovals({ taskId, status: 'pending' })
          .find((a) => !seen.has(a.id))
        if (pending) {
          seen.add(pending.id)
          // What the helper had been sent when the card came up.
          cards.push({
            id: pending.id,
            summary: pending.summary,
            input: pending.input,
            at: computer.sent.length
          })
          const answer = queue.shift()
          if (!answer) return true
          await call(engine!, 'POST', `/v1/approvals/${pending.id}`, { answer })
          return false
        }
        return cards.length > 0 && !engine!.parts.runtime.isRunning(taskId)
      }, 20_000)
    }
    await go([...answers])
    return { computer, model, taskId, cards, go }
  }

  const marks = (computer: FakeComputer): OverlayMark[] => computer.scenes.at(-1)?.marks ?? []

  it('offers Show me first on the plan card, at the laptop', async () => {
    const t = await run([], [])
    expect(t.cards[0]!.input['buttons']).toEqual({ preview: 'Show me first' })
  })

  it('marks where each line would land and what it would type, and sends the helper no input', async () => {
    const t = await run(
      [
        { text: 'screenshot\n' },
        { text: 'click #2\ntype #1 "March totals"\nkey ctrl+s\nclick 150 10 double\n' }
      ],
      ['preview']
    )
    // The card came back: Do it or Cancel.
    expect(t.cards).toHaveLength(2)
    const again = t.cards[1]!
    expect(again.input['buttons']).toEqual({ yes: 'Do it', no: 'Cancel' })
    expect(again.summary).toContain('Nothing was done')
    expect(again.summary).toContain('1. Click "Save"')
    expect(again.summary).toContain('2. Type "March totals" into "Text"')
    expect(again.summary).toContain('3. Press ctrl+s')
    expect(again.summary).toContain('4. Double-click here')
    // The later steps are there in words, as on the plan card.
    expect(again.summary).toContain('Tidy the note')
    expect(again.summary).toContain('Save it')
    // From the plan card to this one the helper was only asked to look.
    const during = sentSince(t.computer, t.cards[0]!.at)
    expect(during).toContain('screenshot')
    expect(during).toContain('controls')
    for (const cmd of during) {
      expect(PREVIEW_COMMANDS.has(cmd), cmd).toBe(true)
      expect(INPUT.test(cmd), cmd).toBe(false)
    }
    expect(t.computer.actions).toEqual([])
    expect(t.computer.landed).toEqual([])
    // A numbered mark where each would land: Save is at [0,0,100,40], Text at [0,100,800,400].
    expect(marks(t.computer)).toEqual([
      { kind: 'step', id: 'p1', at: { x: 50, y: 20 }, n: 1, text: 'Click "Save"' },
      {
        kind: 'step',
        id: 'p2',
        at: { x: 400, y: 300 },
        n: 2,
        text: 'Type "March totals" into "Text"'
      },
      // A key is shown where the typing went, under the step before it.
      { kind: 'step', id: 'p3', at: { x: 400, y: 334 }, n: 3, text: 'Press ctrl+s' },
      { kind: 'step', id: 'p4', at: expect.any(Object), n: 4, text: 'Double-click here' }
    ])
    // The first card was not a yes.
    const first = engine!.parts.store.getApproval(t.cards[0]!.id)!
    expect(first.status).toBe('denied')
  })

  it('does it only after Do it, and then for real from the first step', async () => {
    const t = await run(
      [
        { text: 'screenshot\n' },
        { text: 'click #2\n' },
        { text: 'click #2\ntype #1 "March totals"\n' },
        { text: 'done "Saved the note"' }
      ],
      ['preview', 'approve']
    )
    await until(async () => !engine!.parts.runtime.isRunning(t.taskId), 20_000)
    expect(t.computer.actions).toEqual(['press Save', 'fill Text March totals'])
    // The marks went when the task began for real.
    const begun = t.computer.scenes.findIndex((scene) => scene.marks.length > 0)
    expect(t.computer.scenes.slice(begun).some((scene) => scene.marks.length === 0)).toBe(true)
    expect(marks(t.computer)).toEqual([])
    // Only after the yes was the task given the desktop.
    const after = sentSince(t.computer, t.cards[1]!.at)
    expect(after).toContain('bar')
    expect(after).toContain('watch')
    const task = (await call(engine!, 'GET', `/v1/tasks/${t.taskId}`)).body.task
    expect(task.status).toBe('done')
    const log = (await call(engine!, 'GET', `/v1/tasks/${t.taskId}`)).body.activity as {
      summary: string
    }[]
    expect(log.some((a) => a.summary.includes('Show me first'))).toBe(true)
    expect(log.some((a) => a.summary.includes('said Do it'))).toBe(true)
  })

  it('does nothing at all after Cancel', async () => {
    const t = await run(
      [{ text: 'screenshot\n' }, { text: 'click #2\ntype #1 "x"\n' }, { text: 'Stopped.' }],
      ['preview', 'deny']
    )
    await until(async () => !engine!.parts.runtime.isRunning(t.taskId), 20_000)
    expect(t.computer.actions).toEqual([])
    expect(t.computer.landed).toEqual([])
    for (const cmd of sentSince(t.computer, t.cards[0]!.at))
      expect(INPUT.test(cmd), cmd).toBe(false)
    expect(marks(t.computer)).toEqual([])
    // Nothing stays approved in the helper.
    expect(t.computer.sent.filter((s) => s.cmd === 'policy').at(-1)!.args['apps']).toEqual([])
    expect(t.computer.backgroundOn).toBe(false)
  })

  it('sends nothing when the model uses tool calls instead of lines', async () => {
    const t = await run(
      [
        { toolCalls: [{ name: 'computer_look', input: {} }] },
        {
          toolCalls: [
            { name: 'computer_click', input: { control: 2 } },
            { name: 'computer_type', input: { text: 'March totals', control: 1 } },
            { name: 'computer_key', input: { keys: 'ctrl+s' } },
            { name: 'computer_scroll', input: { direction: 'down', amount: 3, control: 1 } },
            { name: 'computer_drag', input: { from_x: 10, from_y: 10, to_x: 200, to_y: 200 } },
            { name: 'computer_open_app', input: { app: 'Notes' } }
          ]
        },
        { toolCalls: [{ name: 'computer_look', input: {} }] }
      ],
      ['preview']
    )
    expect(t.cards).toHaveLength(2)
    for (const cmd of sentSince(t.computer, t.cards[0]!.at)) {
      expect(PREVIEW_COMMANDS.has(cmd), cmd).toBe(true)
      expect(INPUT.test(cmd), cmd).toBe(false)
    }
    expect(t.computer.actions).toEqual([])
    expect(t.computer.landed).toEqual([])
    expect(t.cards[1]!.summary).toContain('6. Open Notes')
    // A drag is an arrow from where it starts to where it ends.
    expect(marks(t.computer).some((m) => m.kind === 'arrow')).toBe(true)
  })

  it('is not offered from a paired device, on a final step, or with Titan on the screen off', async () => {
    const device = await run([], [], { body: { startedFrom: 'device' } })
    expect(device.cards[0]!.input['buttons']).toBeUndefined()
    const refused = await call(engine!, 'POST', `/v1/approvals/${device.cards[0]!.id}`, {
      answer: 'preview'
    })
    expect(refused.status).toBe(403)
    expect(engine!.parts.store.getApproval(device.cards[0]!.id)!.status).toBe('pending')
    await engine!.close()
    engine = null

    const off = await run([], [], {
      setup: (computer) => {
        computer.settings.overlay = 'off'
      }
    })
    expect(off.cards[0]!.input['buttons']).toBeUndefined()
    await engine!.close()
    engine = null

    // A final step's card (deleting always asks): there is no Show me first on it.
    const final = await run([{ text: 'screenshot\n' }, { text: 'click #3\n' }], ['approve'])
    expect(final.cards).toHaveLength(2)
    expect(final.cards[1]!.summary).toMatch(/Delete note/)
    const no = await call(engine!, 'POST', `/v1/approvals/${final.cards[1]!.id}`, {
      answer: 'preview'
    })
    expect(no.status).toBe(403)
    expect(final.computer.actions).toEqual([])
  })
})

describe('a preview in the service', () => {
  /** A task whose plan card was answered "Show me first". */
  async function previewing(): Promise<{
    computer: FakeComputer
    access: ComputerAccess
    answers: boolean[]
    asked: string[]
  }> {
    const computer = fakeComputer(someWindows())
    computer.background = true
    const answers: boolean[] = []
    const asked: string[] = []
    let first = true
    const access = computer.host.forTask(
      't1',
      async (summary) => {
        asked.push(summary)
        if (first) {
          first = false
          return false
        }
        return answers.shift() ?? false
      },
      { takePreview: () => true }
    )
    await access.plan('Tidy the note', ['Notes'])
    return { computer, access, answers, asked }
  }

  it('refuses in the engine every helper command that is not looking', async () => {
    const t = await previewing()
    expect(t.access.previewing()).toBe(true)
    expect(t.access.oneApproval()).toBe(false)
    await t.access.look()
    const before = t.computer.sent.length
    await t.access.click({ control: 2 })
    await t.access.click({ x: 10, y: 10 }, 'right')
    await t.access.type('hello', { control: 1 })
    await t.access.type('hello')
    await t.access.key('enter')
    await t.access.scroll({ front: true }, 'down', 3)
    await t.access.drag({ x: 1, y: 1 }, { x: 50, y: 50 })
    await t.access.open('Notes')
    await t.access.wait(0)
    // Nothing at all went to the helper for those.
    expect(t.computer.sent.length).toBe(before)
    expect(t.computer.actions).toEqual([])
    // What can't be shown is refused, and still nothing is sent.
    await expect(t.access.type('hunter2', { control: 5 })).rejects.toThrow(/password/)
    await expect(t.access.click({ control: 99 })).rejects.toThrow(/no control #99/)
    expect(() => t.access.vmStart({ folders: [], network: false })).toThrow(PermissionError)
    expect(t.computer.sent.length).toBe(before)
  })

  it('shows at most so many steps', async () => {
    const t = await previewing()
    await t.access.look()
    for (let i = 0; i < PREVIEW_STEPS; i++) await t.access.click({ control: 2 })
    await expect(t.access.click({ control: 2 })).rejects.toThrow(/at most/)
    expect(t.computer.scenes.at(-1)!.marks).toHaveLength(PREVIEW_STEPS)
  })

  it('needs a look before a point can be shown', async () => {
    const t = await previewing()
    await expect(t.access.click({ x: 10, y: 10 })).rejects.toThrow(/Look at the screen first/)
  })

  it('asks Do it or Cancel when it looks again, and ends with nothing done on Cancel', async () => {
    const t = await previewing()
    await t.access.look()
    await t.access.click({ control: 2 })
    t.answers.push(false)
    await expect(t.access.look()).rejects.toThrow(/cancelled/)
    expect(t.asked.at(-1)).toContain('1. Click "Save"')
    expect(t.computer.scenes.at(-1)!.marks).toEqual([])
    expect(t.computer.actions).toEqual([])
    // The task has no desktop: an action now is refused like one before any plan.
    await expect(t.access.click({ control: 2 })).rejects.toThrow(/computer_plan/)
  })

  it('comes back with the card after a few looks that showed nothing', async () => {
    const t = await previewing()
    await t.access.look()
    await t.access.look()
    await t.access.look()
    expect(t.asked).toHaveLength(1)
    t.answers.push(false)
    await expect(t.access.look()).rejects.toThrow(/cancelled/)
    expect(t.asked.at(-1)).toContain('no first step')
  })

  it('goes away when the user stops the task', async () => {
    const t = await previewing()
    await t.access.look()
    await t.access.click({ control: 2 })
    expect(t.computer.scenes.at(-1)!.marks).toHaveLength(1)
    await t.computer.host.release('t1')
    expect(t.computer.scenes.at(-1)!.marks).toEqual([])
    expect(t.computer.actions).toEqual([])
    expect(t.computer.sent.some((s) => INPUT.test(s.cmd))).toBe(false)
  })

  it('takes the desktop on Do it, the way an approved plan does', async () => {
    const t = await previewing()
    await t.access.look()
    await t.access.click({ control: 2 })
    t.answers.push(true)
    const seen = await t.access.look()
    expect(seen.note).toContain('said Do it')
    expect(t.access.previewing()).toBe(false)
    expect(t.access.oneApproval()).toBe(true)
    expect(t.computer.sent.map((s) => s.cmd)).toContain('bar')
    // Now a click is a click.
    await t.access.click({ control: 2 })
    expect(t.computer.actions).toEqual(['press Save'])
  })
})
