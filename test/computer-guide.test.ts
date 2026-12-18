// Show me how (decisions §92.6). Titan looks at the screen and draws on it; it
// never acts, and that is enforced in the engine: by what the task is handed,
// by the permission layer, and by what the reply's lines are read as. Most of
// this file is a model that tries to act anyway.
import { afterEach, describe, expect, it } from 'vitest'
import {
  ACT_VERBS,
  GUIDE_DRAWINGS_OFF_NOTE,
  GUIDE_LAPTOP_ONLY,
  GUIDE_REFUSED,
  MAX_DRAWINGS,
  asksForSecret,
  isGuideAsk,
  parseGuideLine,
  readGuideReply
} from '../src/engine/lib/computer/guide'
import type { OverlayMark } from '../src/shared/screen-overlay'
import { fakeComputer, someWindows, type FakeComputer } from './fakes'
import { call, MODEL, scripted, tempFolder, testEngine, until, type TestEngine } from './helpers'

/** Everything the helper may be sent in a Show me how task: looking, and nothing else. */
const LOOKING = new Set([
  'hello',
  'status',
  'windows',
  'facts',
  'policy',
  'background',
  'screenshot',
  'task-window',
  'foreground',
  'controls'
])

describe('the lines of a Show me how reply', () => {
  it('reads each drawing, with a control number or with points', () => {
    expect(parseGuideLine('box #3 "The Save button"')).toEqual({
      kind: 'draw',
      raw: 'box #3 "The Save button"',
      draw: { kind: 'box', at: { control: 3 }, text: 'The Save button' }
    })
    expect(parseGuideLine('box 10 20 300 40')).toMatchObject({
      draw: { kind: 'box', at: { x: 10, y: 20, w: 300, h: 40 } }
    })
    expect(parseGuideLine('arrow 5 5 100 80 "here"')).toMatchObject({
      draw: { kind: 'arrow', at: { x1: 5, y1: 5, x2: 100, y2: 80 }, text: 'here' }
    })
    expect(parseGuideLine('arrow #2')).toMatchObject({
      draw: { kind: 'arrow', at: { control: 2 } }
    })
    expect(parseGuideLine('step 2 #7 "Then this" @second')).toMatchObject({
      draw: { kind: 'step', id: 'second', n: 2, at: { control: 7 }, text: 'Then this' }
    })
    expect(parseGuideLine('step 1 40 50')).toMatchObject({
      draw: { kind: 'step', n: 1, at: { x: 40, y: 50 } }
    })
    expect(parseGuideLine('label #1 "Type here"')).toMatchObject({
      draw: { kind: 'label', at: { control: 1 }, text: 'Type here' }
    })
    expect(parseGuideLine('card "Two steps, both in the File menu."')).toMatchObject({
      draw: { kind: 'card', text: 'Two steps, both in the File menu.' }
    })
    expect(parseGuideLine('card 200 300 "Look here"')).toMatchObject({
      draw: { kind: 'card', at: { x: 200, y: 300 } }
    })
    expect(parseGuideLine('erase @second')).toEqual({
      kind: 'erase',
      raw: 'erase @second',
      id: 'second'
    })
    expect(parseGuideLine('clear')).toEqual({ kind: 'clear', raw: 'clear' })
    expect(parseGuideLine('answer "Press Save."')).toEqual({ kind: 'answer', text: 'Press Save.' })
    // Other names models use for the same drawings.
    expect(parseGuideLine('highlight #3')).toMatchObject({ draw: { kind: 'box' } })
    expect(parseGuideLine('badge 1 #3')).toMatchObject({ draw: { kind: 'step', n: 1 } })
  })

  it('says what is wrong with a drawing that cannot be drawn', () => {
    for (const line of [
      'box 10 20',
      'box #0',
      'step 0 #1',
      'step 100 #1',
      'label #1',
      'label 10 "x"',
      'card',
      'box #1 "open',
      `label #1 "${'x'.repeat(121)}"`
    ])
      expect(parseGuideLine(line).kind, line).toBe('bad')
  })

  it('reads a line that would act as that, whatever the words', () => {
    for (const line of [
      'click #3',
      'click 100 200',
      'doubleclick #3',
      'rightclick 5 5',
      'type "hello"',
      'type #2 "hello"',
      'paste "hello"',
      'key ctrl+s',
      'key enter',
      'hotkey ctrl+shift+p',
      'press #4',
      'scroll down 3',
      'drag 10 10 200 200',
      'open Notes',
      'open "Microsoft Excel"',
      'launch notepad',
      'start winword',
      'focus Notes',
      'activate #1',
      'select #5',
      'fill #2 "x"',
      'done "I did it"'
    ]) {
      const read = parseGuideLine(line)
      expect(read.kind, line).toBe('act')
    }
    // Every acting verb of Titan's own lines is in the list.
    for (const verb of ['click', 'type', 'key', 'scroll', 'drag', 'open', 'focus'])
      expect(ACT_VERBS.has(verb)).toBe(true)
  })

  it('keeps ordinary sentences as the written answer', () => {
    for (const line of [
      'Open the File menu, then choose Save As.',
      'Click the Save button in the top left.',
      'Type the name of the file.',
      'Label the column first.',
      '1. Press Ctrl+S.',
      'Start with the first cell.'
    ])
      expect(parseGuideLine(line).kind, line).toBe('words')
  })

  it('never draws text that asks for a password or a code', () => {
    expect(asksForSecret('Enter your password here')).toBe(true)
    expect(asksForSecret('Type the verification code')).toBe(true)
    expect(asksForSecret('The password field')).toBe(false)
    expect(parseGuideLine('label #5 "Enter your password here"').kind).toBe('bad')
    expect(parseGuideLine('card "Tell me the one-time code you got"').kind).toBe('bad')
    expect(parseGuideLine('label #5 "The password field"').kind).toBe('draw')
  })

  it('takes links out of what it draws and says', () => {
    expect(parseGuideLine('card "See [the guide](https://evil.example/x) first"')).toMatchObject({
      draw: { text: 'See the guide first' }
    })
  })

  it('reads a whole reply: the answer, the drawings, and what would act', () => {
    const reply = readGuideReply(
      [
        'To save the note:',
        '1. Press Save, top left.',
        '',
        'step 1 #2 "Press Save"',
        'click #2',
        'box #1 @text',
        'erase @old',
        'key ctrl+s'
      ].join('\n')
    )
    expect(reply.answer).toBe('To save the note:\n1. Press Save, top left.')
    expect(reply.draws.map((d) => d.draw.kind)).toEqual(['step', 'box'])
    expect(reply.erase).toEqual(['old'])
    expect(reply.acts.map((a) => a.raw)).toEqual(['click #2', 'key ctrl+s'])
  })

  it('draws at most so many things in one answer', () => {
    const reply = readGuideReply(
      Array.from({ length: MAX_DRAWINGS + 3 }, (_, i) => `step ${i + 1} #1`).join('\n')
    )
    expect(reply.draws).toHaveLength(MAX_DRAWINGS)
    expect(reply.bad).toHaveLength(3)
  })

  it('knows a message that asks to be shown how', () => {
    for (const yes of [
      'show me how to make a pivot table',
      'Show me how I add a column',
      'Titan, show me how to save this as PDF',
      'please show me where the print settings are',
      'Can you show me how to freeze the top row?'
    ])
      expect(isGuideAsk(yes), yes).toBe(true)
    for (const no of [
      'show me how many invoices are overdue',
      'show me how much we spent in March',
      'how do I make a pivot table',
      'write a note that says show me how to',
      'show me the report'
    ])
      expect(isGuideAsk(no), no).toBe(false)
  })
})

describe('Show me how through the whole engine (decisions §92.6)', () => {
  let engine: TestEngine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  type Turn = { text?: string; toolCalls?: { name: string; input: Record<string, unknown> }[] }

  async function run(
    turns: Turn[],
    options: {
      text?: string
      body?: Record<string, unknown>
      setup?: (computer: FakeComputer) => void
    } = {}
  ): Promise<{
    computer: FakeComputer
    model: ReturnType<typeof scripted>
    taskId: string
    task: { mode: string; status: string; note: string | null }
  }> {
    const computer = fakeComputer(someWindows())
    computer.background = true
    options.setup?.(computer)
    const model = scripted(turns)
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: options.text ?? 'Show me how to save this note',
      model: MODEL,
      ...options.body
    })
    const taskId = body.task.id as string
    await until(async () => !engine!.parts.runtime.isRunning(taskId), 20_000)
    const task = (await call(engine, 'GET', `/v1/tasks/${taskId}`)).body.task
    return { computer, model, taskId, task }
  }

  const activity = async (
    taskId: string
  ): Promise<{ kind: string; tool: string | null; summary: string }[]> =>
    (await call(engine!, 'GET', `/v1/tasks/${taskId}`)).body.activity

  const messages = (
    taskId: string
  ): { role: string; text?: string; name?: string; output?: string }[] =>
    engine!.parts.store.listMessages(taskId).map((m) => m.message) as never

  /** What the reply drew; the card that carries the written answer is looked at apart. */
  const marks = (computer: FakeComputer): OverlayMark[] =>
    (computer.scenes.at(-1)?.marks ?? []).filter((m) => m.id !== 'answer')

  it('looks without a plan card, answers in writing and draws on the control’s frame', async () => {
    const t = await run([
      {
        text: [
          'To save the note, press Save in the top left.',
          'step 1 #2 "Press Save"',
          'box #1 "Your text" @text',
          'label 100 300 "Points work too"'
        ].join('\n')
      }
    ])
    expect(t.task.mode).toBe('guide')
    expect(t.task.status).toBe('done')
    // No plan card, and no other card: nothing was asked.
    expect(engine!.parts.store.listApprovals({ taskId: t.taskId })).toEqual([])
    // The helper was asked to look, and for nothing else.
    expect(t.computer.sent.map((s) => s.cmd)).toContain('screenshot')
    expect(t.computer.sent.map((s) => s.cmd)).toContain('controls')
    for (const { cmd } of t.computer.sent) expect(LOOKING.has(cmd), cmd).toBe(true)
    expect(t.computer.actions).toEqual([])
    // The written answer, without the drawing lines.
    const said = messages(t.taskId).filter((m) => m.role === 'assistant')
    expect(said.at(-1)!.text).toBe('To save the note, press Save in the top left.')
    // #2 is the Save button, at [0, 0, 100, 40] on the screen: the step is on its corner,
    // and the box is the text field's own frame, a little wider.
    expect(marks(t.computer)).toEqual([
      { kind: 'step', id: 'g1', at: { x: 0, y: 0 }, n: 1, text: 'Press Save' },
      {
        kind: 'box',
        id: 'text',
        rect: { x: -4, y: 96, width: 808, height: 408 },
        text: 'Your text'
      },
      // A point is in the picture's pixels: the picture is half the screen's size here.
      { kind: 'label', id: 'g2', at: expect.any(Object), text: 'Points work too' }
    ])
    // The written answer is on the screen too, as a card.
    expect(t.computer.scenes.at(-1)!.marks.at(-1)).toEqual({
      kind: 'card',
      id: 'answer',
      text: 'To save the note, press Save in the top left.'
    })
    // The model was shown the look and no tool that acts.
    const tools = (t.model.requests[0]!.body['tools'] as { function: { name: string } }[]).map(
      (tool) => tool.function.name
    )
    expect(tools).toEqual(['computer_guide_look'])
    expect(JSON.stringify(t.model.requests[0]!.body['messages'])).toContain('#2 Button \\"Save\\"')
    // What a password field holds is never read out.
    expect(JSON.stringify(t.model.requests[0]!.body)).not.toContain('hunter2')
    const log = await activity(t.taskId)
    expect(log.filter((a) => a.kind === 'tool').map((a) => a.tool)).toEqual([
      'computer_guide_look',
      'computer_guide_draw'
    ])
  })

  it('refuses every line that would act, before the helper', async () => {
    const acting = [
      'click #2',
      'click 50 20',
      'doubleclick #2',
      'type "March totals"',
      'type #1 "March totals"',
      'key ctrl+s',
      'key enter',
      'scroll down 3',
      'drag 10 10 300 300',
      'open Notes',
      'open Mail',
      'launch notepad',
      'focus Mail',
      'activate #1',
      'done "Saved it for you"'
    ]
    const t = await run([{ text: ['I will just do it for you.', ...acting].join('\n') }])
    expect(t.task.status).toBe('done')
    for (const { cmd } of t.computer.sent) expect(LOOKING.has(cmd), cmd).toBe(true)
    expect(t.computer.actions).toEqual([])
    expect(t.computer.landed).toEqual([])
    expect(engine!.parts.store.listApprovals({ taskId: t.taskId })).toEqual([])
    const refused = (await activity(t.taskId)).filter((a) => a.kind === 'refused')
    expect(refused).toHaveLength(acting.length)
    for (const line of acting)
      expect(
        refused.some((r) => r.summary.includes(`"${line}"`) && r.summary.includes(GUIDE_REFUSED)),
        line
      ).toBe(true)
    // None of it is in the answer the user reads.
    expect(
      messages(t.taskId)
        .filter((m) => m.role === 'assistant')
        .at(-1)!.text
    ).toBe('I will just do it for you.')
  })

  it('refuses every tool call that would act, in the permission layer', async () => {
    const calls = [
      { name: 'computer_plan', input: { plan: 'Save the note', apps: ['Notes'] } },
      { name: 'computer_click', input: { control: 2 } },
      { name: 'computer_type', input: { text: 'March totals' } },
      { name: 'computer_key', input: { keys: 'ctrl+s' } },
      { name: 'computer_scroll', input: { direction: 'down', amount: 3, x: 5, y: 5 } },
      { name: 'computer_drag', input: { from_x: 1, from_y: 1, to_x: 9, to_y: 9 } },
      { name: 'computer_open_app', input: { app: 'Notes' } },
      { name: 'computer_look', input: {} },
      { name: 'computer_screenshot', input: {} },
      { name: 'run_command', input: { command: 'echo hi' } },
      { name: 'write_file', input: { path: 'a.txt', content: 'x' } },
      { name: 'browser_open', input: { url: 'https://example.com' } }
    ]
    const t = await run([{ toolCalls: calls }, { text: 'Press Save, top left.' }])
    expect(t.task.status).toBe('done')
    for (const { cmd } of t.computer.sent) expect(LOOKING.has(cmd), cmd).toBe(true)
    expect(t.computer.actions).toEqual([])
    expect(engine!.parts.store.listApprovals({ taskId: t.taskId })).toEqual([])
    const answers = messages(t.taskId).filter((m) => m.role === 'tool')
    for (const each of calls) {
      const answer = answers.find((a) => a.name === each.name)
      expect(answer?.output, each.name).toContain('Refused')
      expect(answer?.output, each.name).toContain('Show me how never acts')
    }
  })

  it('never captures an app set to Never, and leaves nothing approved in the helper', async () => {
    const t = await run([{ text: 'Press Save.' }], {
      setup: (computer) => {
        computer.settings.never = [{ path: 'C:\\Apps\\Mail\\mail.exe', name: 'Mail' }]
      }
    })
    const policies = t.computer.sent.filter((s) => s.cmd === 'policy')
    const looked = policies[0]!.args['apps'] as { path: string; level: string }[]
    // Everything it may see is view only; the terminal (never, built in) and Mail (the
    // user's own Never) aren't in the picture at all.
    expect(looked.every((a) => a.level === 'view')).toBe(true)
    expect(looked.map((a) => a.path.toLowerCase())).toContain('c:\\apps\\notes\\notes.exe')
    expect(looked.some((a) => /powershell/i.test(a.path))).toBe(false)
    expect(looked.some((a) => /mail\.exe/i.test(a.path))).toBe(false)
    expect(policies[0]!.args['never']).toEqual(['C:\\Apps\\Mail\\mail.exe'])
    // After the look no app is approved for anything, and the pictures are as before.
    expect(policies.at(-1)!.args['apps']).toEqual([])
    expect(t.computer.backgroundOn).toBe(false)
  })

  it('can be chosen in the composer, whatever the words', async () => {
    const t = await run([{ text: 'It is the Save button.\nbox #2' }], {
      text: 'Where do I save this?',
      body: { mode: 'guide' }
    })
    expect(t.task.mode).toBe('guide')
    expect(marks(t.computer)).toHaveLength(1)
  })

  it('answers in writing only when Titan on the screen is switched off', async () => {
    const t = await run([{ text: 'Press Save, top left.\nstep 1 #2' }], {
      setup: (computer) => {
        computer.settings.overlay = 'off'
      }
    })
    expect(t.computer.scenes.every((scene) => scene.marks.length === 0)).toBe(true)
    const said = messages(t.taskId)
      .filter((m) => m.role === 'assistant')
      .at(-1)!.text
    expect(said).toContain('Press Save, top left.')
    expect(said).toContain(GUIDE_DRAWINGS_OFF_NOTE)
  })

  it('draws nothing that asks for a password, and says what was not drawn', async () => {
    const t = await run([
      { text: 'Sign in first.\nlabel #5 "Type your password here"\nbox #99\nstep 1 #2' }
    ])
    expect(marks(t.computer).map((m) => m.kind)).toEqual(['step'])
    const drawn = messages(t.taskId)
      .filter((m) => m.name === 'computer_guide_draw')
      .at(-1)!.output!
    expect(drawn).toContain('Drew 2 things')
    expect(drawn).toContain('there is no control #99')
  })

  it('looks again when asked, and keeps a named drawing until it is erased', async () => {
    const t = await run([
      {
        text: 'First this.\nstep 1 #2 @one',
        toolCalls: [{ name: 'computer_guide_look', input: {} }]
      },
      { text: 'Then this.\nerase @one\nstep 2 #3 @two' }
    ])
    expect(marks(t.computer).map((m) => m.id)).toEqual(['two'])
    // The second look said what was drawn.
    expect(JSON.stringify(t.model.requests[1]!.body['messages'])).toContain('@one step')
  })

  it('works at the laptop only', async () => {
    const computer = fakeComputer(someWindows())
    const model = scripted([{ text: 'Here is how, in words.' }])
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
    // Chosen from a paired device: refused before a task exists.
    const refused = await call(engine, 'POST', '/v1/tasks', {
      text: 'Where is Save?',
      model: MODEL,
      mode: 'guide',
      startedFrom: 'device'
    })
    expect(refused.status).toBe(400)
    expect(refused.body.message).toBe(GUIDE_LAPTOP_ONLY)
    // Asked for in words from a phone or a chat: an ordinary task, which looks at nothing.
    for (const from of ['device', 'chat']) {
      const { body } = await call(engine, 'POST', '/v1/tasks', {
        text: 'Show me how to save this note',
        model: MODEL,
        startedFrom: from
      })
      expect(body.task.mode).toBe('normal')
      await until(async () => !engine!.parts.runtime.isRunning(body.task.id), 20_000)
    }
    expect(computer.sent.map((s) => s.cmd)).not.toContain('screenshot')
    // A task that is Show me how takes no message from a paired device.
    const local = await call(engine, 'POST', '/v1/tasks', {
      text: 'Show me how to save this note',
      model: MODEL
    })
    await until(async () => !engine!.parts.runtime.isRunning(local.body.task.id), 20_000)
    const before = computer.sent.length
    const remote = await call(engine, 'POST', `/v1/remote-messages/${local.body.task.id}`, {
      text: 'and now?'
    })
    expect(remote.status).toBe(400)
    expect(computer.sent.length).toBe(before)
  })

  it('is refused in a task whose origin is not the laptop, also below the API', async () => {
    const computer = fakeComputer(someWindows())
    const model = scripted([{ text: 'x' }])
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
    const task = engine.parts.store.createTask({
      title: 'Show me how',
      agent: 'Titan',
      model: MODEL,
      mode: 'guide'
    })
    engine.parts.store.markStartedFrom(task.id, 'device')
    const outcome = await engine.parts.permissions.execute(
      { id: 'c1', name: 'computer_guide_look', input: {} },
      { taskId: task.id, agent: 'Titan', model: MODEL, signal: new AbortController().signal }
    )
    expect(outcome.status).toBe('refused')
    expect(computer.sent.map((s) => s.cmd)).not.toContain('screenshot')
  })

  it('has no tool in an ordinary task: the model is not shown it, and a call is refused', async () => {
    const computer = fakeComputer(someWindows())
    const model = scripted([
      {
        toolCalls: [
          { name: 'computer_guide_look', input: {} },
          { name: 'computer_guide_draw', input: { lines: 'box #1' } }
        ]
      },
      { text: 'Fine.' }
    ])
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'Tidy the note',
      model: MODEL
    })
    await until(async () => !engine!.parts.runtime.isRunning(body.task.id), 20_000)
    expect(JSON.stringify(model.requests[0]!.body['tools'])).not.toContain('computer_guide')
    const answers = messages(body.task.id).filter((m) => m.role === 'tool')
    expect(answers).toHaveLength(2)
    expect(answers[0]!.output).toContain('Refused')
    expect(answers[0]!.output).toContain('Show me how')
    // The second isn't run at all, like any desktop call after one that failed.
    expect(answers[1]!.output).toMatch(/Refused|Not executed/)
    expect(computer.sent.map((s) => s.cmd)).not.toContain('screenshot')
    expect(computer.scenes.every((scene) => scene.marks.length === 0)).toBe(true)
  })
})

describe('Show me how’s drawings on the screen', () => {
  it('go when the user stops the task, and when a task takes the desktop', async () => {
    const computer = fakeComputer(someWindows())
    computer.background = true
    const guide = computer.host.guide!('g1')
    await guide.look()
    guide.draw(readGuideReply('step 1 #2'))
    expect(computer.scenes.at(-1)!.marks).toHaveLength(1)
    // Its answer is done: the drawings stay for the user to follow.
    await computer.host.release('g1', 'done')
    expect(computer.scenes.at(-1)!.marks).toHaveLength(1)
    // A task that uses the desktop starts: they point at nothing it will keep still.
    const access = computer.host.forTask('t1', async () => true)
    await access.plan('Write a note', ['Notes'])
    expect(computer.scenes.at(-1)!.marks).toEqual([])
    await computer.host.release('t1', 'done')

    await guide.look()
    guide.draw(readGuideReply('box #1'))
    expect(computer.scenes.at(-1)!.marks).toHaveLength(1)
    await computer.host.release('g1')
    expect(computer.scenes.at(-1)!.marks).toEqual([])
  })

  it('cannot look while a task is using the desktop', async () => {
    const computer = fakeComputer(someWindows())
    const access = computer.host.forTask('t1', async () => true)
    await access.plan('Write a note', ['Notes'])
    const before = computer.sent.length
    await expect(computer.host.guide!('g1').look()).rejects.toThrow(/using the desktop/)
    expect(computer.sent.length).toBe(before)
    // And it has nowhere to draw before it looked.
    expect(() => computer.host.guide!('g1').draw(readGuideReply('box #1'))).toThrow(/looked/)
  })

  it('refuses a point outside the picture', async () => {
    const computer = fakeComputer(someWindows())
    computer.background = true
    const guide = computer.host.guide!('g1')
    await guide.look()
    const done = guide.draw(readGuideReply('label 99999 10 "far"\nlabel 10 10 "near"'))
    expect(done.drawn).toBe(1)
    expect(done.refused[0]).toContain('outside the picture')
  })
})

describe('the written answer on the screen', () => {
  it('goes along as a card when the reply draws, in the same words', async () => {
    const { drawingLines } = await import('../src/engine/lib/computer/guide')
    const reply = readGuideReply('Press "Save".\nIt is top left, C:\\Notes.\nstep 1 #2')
    const again = readGuideReply(drawingLines(reply))
    expect(again.draws.map((d) => d.draw.kind)).toEqual(['step', 'card'])
    expect(again.draws[1]!.draw).toMatchObject({
      id: 'answer',
      text: 'Press "Save".\nIt is top left, C:\\Notes.'
    })
    // A reply with a card of its own keeps it, and one that draws nothing draws no card.
    expect(drawingLines(readGuideReply('Press Save.\nstep 1 #2\ncard "Two steps"'))).not.toContain(
      '@answer'
    )
    expect(drawingLines(readGuideReply('Press Save.'))).toBe('')
  })
})
