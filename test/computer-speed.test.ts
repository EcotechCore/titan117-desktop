// Faster computer use, step one (decisions §90): numbered controls found again
// before they are used, a screen that is always ready and never on disk, and
// lines that run while the model writes. Every rule of §89 stays, so most of
// this file is about what still refuses, asks or stops.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  FINAL_KINDS,
  FINAL_STEP,
  FINAL_WORDS,
  STILL_ASKS_WORDS,
  ALWAYS_ASKS,
  COVERED_KINDS
} from '../src/engine/lib/final-step'
import { PermissionError } from '../src/engine/lib/folders'
import {
  createLineTurn,
  LINES_RULES,
  lineSummary,
  linesFor,
  MAX_LINES,
  parseLine,
  StreamGuard,
  type LineCall
} from '../src/engine/lib/computer/lines'
import { createComputerHost, type ComputerAccess } from '../src/engine/lib/computer/service'
import { fakeComputer, someWindows, type FakeComputer } from './fakes'
import { call, MODEL, scripted, tempFolder, testEngine, until, type TestEngine } from './helpers'

/** A task's access where every card is answered from a queue; an empty queue says no. */
function task(
  computer: FakeComputer,
  id = 't1'
): { access: ComputerAccess; answers: boolean[]; asked: string[] } {
  const answers: boolean[] = []
  const asked: string[] = []
  const access = computer.host.forTask(id, async (summary) => {
    asked.push(summary)
    return answers.shift() ?? false
  })
  return { access, answers, asked }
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

/** A task whose plan for Notes was approved and whose controls were read. */
async function inNotes(
  windows = someWindows()
): Promise<ReturnType<typeof task> & { computer: FakeComputer; list: string }> {
  const computer = fakeComputer(windows)
  const t = task(computer)
  t.answers.push(true)
  await t.access.plan('Tidy the note', ['Notes'])
  const list = await t.access.controls('Notes')
  return { ...t, computer, list }
}

describe('a line of the model’s reply (decisions §90.6)', () => {
  const callOf = (line: string): LineCall | string => {
    const parsed = parseLine(line)
    return parsed.kind === 'command' ? parsed.call : parsed.kind
  }

  it('becomes the matching computer call', () => {
    expect(callOf('click #12')).toEqual({ name: 'computer_click', input: { control: 12 } })
    expect(callOf('click 640 400 right')).toEqual({
      name: 'computer_click',
      input: { x: 640, y: 400, button: 'right' }
    })
    expect(callOf('Click #3 double')).toEqual({
      name: 'computer_click',
      input: { control: 3, clicks: 2 }
    })
    expect(callOf('type "March totals"')).toEqual({
      name: 'computer_type',
      input: { text: 'March totals' }
    })
    expect(callOf('type #4 "He said \\"hi\\""')).toEqual({
      name: 'computer_type',
      input: { control: 4, text: 'He said "hi"' }
    })
    expect(callOf('key ctrl+s')).toEqual({ name: 'computer_key', input: { keys: 'ctrl+s' } })
    expect(callOf('key down x3')).toEqual({
      name: 'computer_key',
      input: { keys: 'down', repeat: 3 }
    })
    expect(callOf('scroll #3 down 3')).toEqual({
      name: 'computer_scroll',
      input: { control: 3, direction: 'down', amount: 3 }
    })
    expect(callOf('scroll 10 20 up')).toEqual({
      name: 'computer_scroll',
      input: { x: 10, y: 20, direction: 'up' }
    })
    expect(callOf('drag 1 2 3 4')).toEqual({
      name: 'computer_drag',
      input: { from_x: 1, from_y: 2, to_x: 3, to_y: 4 }
    })
    expect(callOf('wait 1')).toEqual({ name: 'computer_wait', input: { seconds: 1 } })
    expect(callOf('screenshot')).toEqual({ name: 'computer_look', input: {} })
    expect(parseLine('done "Saved the sheet"')).toMatchObject({
      kind: 'done',
      summary: 'Saved the sheet'
    })
    expect(parseLine('done')).toMatchObject({ kind: 'done', summary: '' })
    expect(callOf('')).toBe('blank')
    expect(callOf('```')).toBe('blank')
  })

  it('is never guessed at: what is not exactly a command is unreadable', () => {
    for (const line of [
      'click the Send button',
      'click #0',
      'click #12 hard',
      'click 10',
      'click #2 "Send"',
      'please click #2',
      '1. click #2',
      '- click #2',
      'type hello',
      'type "unfinished',
      'type #4',
      'type "a" "b"',
      'key ctrl+',
      'key ctrl+s now',
      'key win+r; rm -rf',
      'scroll #3 sideways',
      'scroll #3 down 99',
      'drag 1 2 3',
      'wait a bit',
      'wait 31',
      'screenshot now',
      'done and dusted',
      'Done.',
      'run_command "del *"',
      'open PowerShell',
      'open ""',
      'find Save',
      'move #0',
      'move 10',
      'hold win',
      'hold ctrl alt',
      'hold mouse middle',
      'release',
      'inspect 1 2 3',
      'inspect 1 2 0 5',
      'focus 3',
      'focus #2 now',
      'select #2',
      'select #2 March',
      'select 10 20 "March"',
      'select #2 "March" "April"',
      '{"name":"computer_click","input":{"control":2}}'
    ])
      expect(parseLine(line).kind, line).toBe('unreadable')
  })

  it('reads the commands of decisions §100.11 and §100.13', () => {
    const callOf = (line: string): unknown => {
      const parsed = parseLine(line)
      return parsed.kind === 'command' ? parsed.call : parsed.kind
    }
    expect(callOf('move 120 340')).toEqual({ name: 'computer_move', input: { x: 120, y: 340 } })
    expect(callOf('move #4')).toEqual({ name: 'computer_move', input: { control: 4 } })
    expect(callOf('hold shift')).toEqual({ name: 'computer_hold', input: { key: 'shift' } })
    expect(callOf('release shift')).toEqual({
      name: 'computer_hold',
      input: { key: 'shift', release: true }
    })
    expect(callOf('hold mouse')).toEqual({ name: 'computer_hold', input: { mouse: 'left' } })
    expect(callOf('release mouse right')).toEqual({
      name: 'computer_hold',
      input: { mouse: 'right', release: true }
    })
    expect(callOf('inspect 10 20 300 200')).toEqual({
      name: 'computer_inspect',
      input: { x: 10, y: 20, w: 300, h: 200 }
    })
    expect(callOf('focus #3')).toEqual({ name: 'computer_focus', input: { control: 3 } })
    expect(callOf('select #4 "March"')).toEqual({
      name: 'computer_select',
      input: { control: 4, item: 'March' }
    })
    expect(callOf('choose #4 "Customer 087"')).toEqual({
      name: 'computer_select',
      input: { control: 4, item: 'Customer 087' }
    })
    expect(callOf('open "Notes"')).toEqual({ name: 'computer_open_app', input: { app: 'Notes' } })
    expect(callOf('open "example.com"')).toEqual({
      name: 'computer_open_app',
      input: { app: 'example.com' }
    })
    expect(callOf('find "Save as"')).toEqual({ name: 'computer_find', input: { what: 'Save as' } })
  })

  it('only maps onto computer action tools: no line can name another tool', () => {
    const names = new Set<string>()
    for (const line of [
      'click #1',
      'type "x"',
      'key a',
      'scroll #1 up',
      'drag 1 2 3 4',
      'wait 1',
      'screenshot'
    ]) {
      const parsed = parseLine(line)
      if (parsed.kind === 'command') names.add(parsed.call.name)
    }
    expect(names.size).toBe(7)
    expect([...names].every((n) => n.startsWith('computer_'))).toBe(true)
    expect(names.has('computer_plan')).toBe(false)
    // The words the model is given name every command.
    for (const verb of ['click', 'type', 'key', 'scroll', 'drag', 'wait', 'screenshot', 'done'])
      expect(LINES_RULES, verb).toMatch(new RegExp(`^\\s*${verb}\\b`, 'm'))
  })

  it('is on by default except for Claude on the Anthropic key, and the user’s choice wins', () => {
    expect(linesFor('openrouter', false, 'auto')).toBe(true)
    expect(linesFor('local', false, 'auto')).toBe(true)
    expect(linesFor('anthropic', true, 'auto')).toBe(false)
    expect(linesFor('anthropic', true, 'lines')).toBe(true)
    expect(linesFor('openrouter', false, 'tools')).toBe(false)
  })
})

describe('a reply that streams twice (decisions §90.6)', () => {
  it('passes each part on once, in order', () => {
    const guard = new StreamGuard()
    expect(guard.feed('click #1\n', { offset: 0, attempt: 0 })).toBe('click #1\n')
    // The same piece again.
    expect(guard.feed('click #1\n', { offset: 0, attempt: 0 })).toBe('')
    // A retried reply starts over: only what is new comes through.
    expect(guard.feed('click #1\nkey ctrl+s\n', { offset: 0, attempt: 1 })).toBe('key ctrl+s\n')
    expect(guard.text).toBe('click #1\nkey ctrl+s\n')
    expect(guard.diverged).toBeNull()
  })

  it('stops trusting a reply that starts over with other lines', () => {
    const guard = new StreamGuard()
    guard.feed('click #1\n', { offset: 0, attempt: 0 })
    expect(guard.feed('click #2\n', { offset: 0, attempt: 1 })).toBe('')
    expect(guard.diverged).not.toBeNull()
    expect(guard.feed('key a\n', { offset: 9, attempt: 1 })).toBe('')
  })

  it('lets the model write the same line twice on purpose', () => {
    const guard = new StreamGuard()
    expect(guard.feed('scroll #1 down\n') + guard.feed('scroll #1 down\n')).toBe(
      'scroll #1 down\nscroll #1 down\n'
    )
  })
})

describe('a turn of lines (decisions §90.6)', () => {
  /** A turn whose lines are "run" by writing them down; `refuse` names the calls that fail. */
  function turn(refuse: (call: LineCall) => boolean = () => false): {
    ran: string[]
    lines: ReturnType<typeof createLineTurn>
  } {
    const ran: string[] = []
    const lines = createLineTurn({
      async run(lineCall) {
        // Slow enough that later lines arrive while this one runs.
        await new Promise((r) => setTimeout(r, 2))
        ran.push(`${lineCall.name} ${JSON.stringify(lineCall.input)}`)
        return !refuse(lineCall)
      }
    })
    return { ran, lines }
  }

  it('runs each line as soon as it is complete, in order', async () => {
    const { ran, lines } = turn()
    lines.feed('click #1\nty')
    await until(() => ran.length === 1)
    // Half a line never runs.
    expect(ran).toEqual(['computer_click {"control":1}'])
    lines.feed('pe "a"\nkey ctrl+s')
    const report = await lines.end('click #1\ntype "a"\nkey ctrl+s')
    expect(ran).toEqual([
      'computer_click {"control":1}',
      'computer_type {"text":"a"}',
      'computer_key {"keys":"ctrl+s"}'
    ])
    expect(report).toMatchObject({ mode: 'lines', stopped: null, done: null })
    expect(report.entries.map((e) => e.state)).toEqual(['ran', 'ran', 'ran'])
  })

  it('stops at a refused line: the lines after it are not run, and the model is told which ran', async () => {
    const { ran, lines } = turn((c) => c.name === 'computer_type')
    const text = 'click #1\ntype "a"\nkey enter\nclick #2\n'
    lines.feed(text)
    const report = await lines.end(text)
    expect(ran).toEqual(['computer_click {"control":1}', 'computer_type {"text":"a"}'])
    expect(report.entries.map((e) => e.state)).toEqual(['ran', 'ran', 'not-run', 'not-run'])
    expect(report.stopped).not.toBeNull()
    const said = lineSummary(report)
    expect(said).toMatch(/key enter.*not run/)
    expect(said).toMatch(/click #2.*not run/)
  })

  it('runs a line the stream repeats once', async () => {
    const { ran, lines } = turn()
    lines.feed('click #1\n', { offset: 0, attempt: 0 })
    lines.feed('click #1\n', { offset: 0, attempt: 0 })
    // The provider tried again and the reply came from the start.
    lines.feed('click #1\nkey ctrl+s\n', { offset: 0, attempt: 1 })
    const report = await lines.end('click #1\nkey ctrl+s\n')
    expect(ran).toEqual(['computer_click {"control":1}', 'computer_key {"keys":"ctrl+s"}'])
    expect(report.stopped).toBeNull()
  })

  it('stops when a retried reply differs from the lines that already ran', async () => {
    const { ran, lines } = turn()
    lines.feed('click #1\n', { offset: 0, attempt: 0 })
    lines.feed('click #9\nkey delete\n', { offset: 0, attempt: 1 })
    const report = await lines.end('click #9\nkey delete\n')
    expect(ran).toEqual(['computer_click {"control":1}'])
    expect(report.stopped).not.toBeNull()
  })

  it('stops at a line it cannot read', async () => {
    const { ran, lines } = turn()
    const text = 'click #1\nnow press the Send button\nkey enter\n'
    lines.feed(text)
    const report = await lines.end(text)
    expect(ran).toEqual(['computer_click {"control":1}'])
    expect(report.entries.map((e) => e.state)).toEqual(['ran', 'unreadable', 'not-run'])
    expect(lineSummary(report)).toMatch(/now press the Send button/)
    expect(lineSummary(report)).toMatch(/key enter.*not run/)
  })

  it('runs nothing of a reply that begins with ordinary words', async () => {
    const { ran, lines } = turn()
    const text = 'I will save it now.\nkey ctrl+s\n'
    lines.feed(text)
    const report = await lines.end(text)
    expect(ran).toEqual([])
    expect(report).toMatchObject({ mode: 'prose', mixed: true, entries: [] })
    expect(lineSummary(report)).toMatch(/nothing was run/i)
    // A plain answer is just an answer.
    const plain = turn()
    plain.lines.feed('The sheet is saved.')
    expect(await plain.lines.end('The sheet is saved.')).toMatchObject({
      mode: 'prose',
      mixed: false
    })
  })

  it(`runs at most ${MAX_LINES} lines of one reply`, async () => {
    const { ran, lines } = turn()
    const text = Array.from({ length: 8 }, (_, i) => `click #${i + 1}`).join('\n')
    lines.feed(text)
    const report = await lines.end(text)
    expect(ran).toHaveLength(MAX_LINES)
    expect(report.entries.map((e) => e.state).slice(-2)).toEqual(['over', 'not-run'])
    expect(report.stopped).not.toBeNull()
  })

  it('never runs the last line of a reply that was cut short, nor a line after done', async () => {
    const cut = turn()
    cut.lines.feed('click #1\nclick #1')
    // "click #1" may be the start of "click #12".
    const report = await cut.lines.end('click #1\nclick #1', true)
    expect(cut.ran).toEqual(['computer_click {"control":1}'])
    expect(report.stopped).not.toBeNull()
    const done = turn()
    const text = 'key ctrl+s\ndone "Saved"\nkey delete\n'
    done.lines.feed(text)
    const after = await done.lines.end(text)
    expect(done.ran).toEqual(['computer_key {"keys":"ctrl+s"}'])
    expect(after.done).toBe('Saved')
    expect(after.entries.map((e) => e.state)).toEqual(['ran', 'done', 'not-run'])
  })
})

describe('numbered controls (decisions §90.4)', () => {
  it('numbers the controls of a step, and uses one through UI Automation', async () => {
    const t = await inNotes()
    expect(t.list).toContain('#1 Edit "Text"')
    expect(t.list).toContain('#2 Button "Save"')
    const done = await t.access.click({ control: 2 })
    expect(done.text).toBe('Clicked "Save" in Notes')
    // Found again just before: looked at, then pressed, with no mouse.
    expect(t.computer.commands.slice(-3)).toEqual(['control-peek', 'crop', 'control-press'])
    expect(t.computer.actions).toEqual(['press Save'])
  })

  it('clicks its middle when UI Automation cannot use it, and for a right click', async () => {
    const windows = someWindows()
    windows[0].controls[1].noPattern = true
    const t = await inNotes(windows)
    await t.access.click({ control: 2 })
    expect(t.computer.actions).toEqual(['click 50,20'])
    await t.access.click({ control: 1 }, 'right')
    expect(t.computer.actions).toEqual(['click 50,20', 'click 400,300'])
    expect(t.computer.commands).not.toContain('at')
  })

  it('refuses a control that changed since the list was read', async () => {
    const windows = someWindows()
    windows[0].controls[1].id = 'btnSave'
    const t = await inNotes(windows)
    // The same button now says something else.
    t.computer.windows[0].controls[1].name = 'Save and send'
    const said = await refused(t.access.click({ control: 2 }))
    expect(said).toMatch(/Control #2 wasn't used/)
    expect(said).toMatch(/has changed since the controls were read/)
    expect(said).toMatch(/was "Save" and is now "Save and send"/)
    expect(said).toMatch(/Read the controls again/)
    expect(t.computer.actions).toEqual([])
    // Only the plan was ever asked about.
    expect(t.asked).toHaveLength(1)
    // Scrolling at it and typing into a changed field are refused the same way.
    expect(await refused(t.access.scroll({ control: 2 }, 'down', 3))).toMatch(/has changed/)
    t.computer.windows[0].controls[0].name = 'Recipient'
    expect(await refused(t.access.type('hello', { control: 1 }))).toMatch(/is gone|has changed/)
    expect(t.computer.actions).toEqual([])
  })

  it('refuses a control that is gone, a field that became a password field, and a number not in the list', async () => {
    const t = await inNotes()
    t.computer.windows[0].controls.splice(1, 1)
    expect(await refused(t.access.click({ control: 2 }))).toMatch(/is gone/)
    t.computer.windows[0].controls[0].password = true
    expect(await refused(t.access.type('hello', { control: 1 }))).toMatch(/a password field now/)
    expect(await refused(t.access.click({ control: 99 }))).toMatch(/no control #99/)
    // Its window was closed.
    t.computer.windows.splice(0, 1)
    expect(await refused(t.access.click({ control: 3 }))).toMatch(/window was closed/)
    expect(t.computer.actions).toEqual([])
  })

  it('tells two controls with the same name apart by their place, and refuses when it cannot', async () => {
    const windows = someWindows()
    windows[0].controls.push({ type: 'Button', name: 'Save', rect: [400, 0, 100, 40] })
    const t = await inNotes(windows)
    expect(t.list).toContain('#6 Button "Save"')
    await t.access.click({ control: 6 })
    expect(t.computer.actions).toEqual(['press Save'])
    // The buttons moved around: none called Save stands where #6 stood.
    t.computer.windows[0].controls.splice(5, 1)
    t.computer.windows[0].controls.splice(
      1,
      0,
      { type: 'Button', name: 'Save', rect: [500, 0, 100, 40] },
      { type: 'Button', name: 'New', rect: [600, 0, 50, 40] }
    )
    expect(await refused(t.access.click({ control: 6 }))).toMatch(/several are called that now/)
    expect(t.computer.actions).toEqual(['press Save'])
  })

  it('asks every time before a final-step control named by its number', async () => {
    const t = await inNotes()
    expect(t.list).toContain('#3 Button "Delete note"')
    // No: nothing is pressed.
    expect(await refused(t.access.click({ control: 3 }))).toMatch(/didn't approve "Delete note"/)
    expect(t.computer.actions).toEqual([])
    expect(t.computer.commands).not.toContain('control-press')
    expect(t.asked[1]).toMatch(/Delete note/)
    expect(t.asked[1]).toMatch(/final step/i)
    // Yes: pressed, and the helper is told the user was asked.
    t.answers.push(true)
    await t.access.click({ control: 3 })
    expect(t.computer.actions).toEqual(['press Delete note'])
    // One yes is not the next.
    expect(await refused(t.access.click({ control: 3 }))).toMatch(/didn't approve/)
    expect(t.asked).toHaveLength(4)
  })

  it('presses a control whose name cannot be read without a card of its own (decisions §91.3)', async () => {
    const t = await inNotes()
    await t.access.click({ control: 4 })
    // Only the plan card was shown.
    expect(t.asked).toHaveLength(1)
    expect(t.computer.actions).toEqual(['press '])
  })

  it('keeps the helper’s own list of final-step words the same as the engine’s', () => {
    const source = readFileSync(join(__dirname, '..', 'helper', 'computer', 'Numbered.cs'), 'utf8')
    // By kind (decisions §90.13, §91.4): the plan card's yes covers only four of the kinds,
    // and the helper decides that again from its own copy.
    const listed = (name: string): string | undefined =>
      new RegExp(`const string ${name}\\s*=\\s*"([^"]+)"`).exec(source)?.[1]
    for (const kind of FINAL_KINDS) {
      const name = kind[0].toUpperCase() + kind.slice(1)
      expect(listed(name), name).toBe(FINAL_WORDS[kind].join('|'))
    }
    expect(listed('StillAsks')).toBe(STILL_ASKS_WORDS)
    expect(source).toContain('Of(Send + "|" + Publish + "|" + Post + "|" + Submit)')
    expect(source).toContain('Of(Pay + "|" + Order + "|" + Delete)')
    expect(COVERED_KINDS).toEqual(['send', 'publish', 'post', 'submit'])
    expect(ALWAYS_ASKS).toEqual(['pay', 'order', 'delete'])
    // "Submit" is a final step (decisions §90.14), in the helper's copy too.
    expect(listed('Submit')).toBe('submit|sign up|register')
    // Every word is in the one pattern the browser tools and computer use read names with.
    for (const kind of FINAL_KINDS)
      for (const word of FINAL_WORDS[kind]) expect(FINAL_STEP.test(`The ${word} button`)).toBe(true)
  })

  it('keeps the app’s level: view only is never clicked, click only is never typed in', async () => {
    const computer = fakeComputer(someWindows())
    const t = task(computer)
    t.answers.push(true)
    await t.access.plan('Look around', ['Notes', 'Chrome', 'Visual Studio Code'])
    await t.access.controls('Chrome')
    expect(await refused(t.access.click({ control: 1 }))).toMatch(/view only/)
    await t.access.controls('Visual Studio Code')
    expect(await refused(t.access.type('x', { control: 1 }))).toMatch(/click only/)
    await t.access.click({ control: 1 })
    expect(computer.actions).toEqual(['press Explorer'])
  })

  it('types into a numbered field, never a password field and never a button', async () => {
    const t = await inNotes()
    expect(await t.access.type('March totals', { control: 1 })).toBe(
      'Put 12 characters in "Text" in Notes'
    )
    expect(t.computer.actions).toEqual(['fill Text March totals'])
    expect(await refused(t.access.type('hunter3', { control: 5 }))).toMatch(
      /never types a password/
    )
    expect(await refused(t.access.type('x', { control: 2 }))).toMatch(/not a field to type in/)
    expect(t.computer.actions).toEqual(['fill Text March totals'])
    // A field UI Automation can't set: clicked, its text selected, then typed.
    t.computer.windows[0].controls[0].noPattern = true
    await t.access.type('again', { control: 1 })
    expect(t.computer.actions.slice(1)).toEqual(['click 400,300', 'key ctrl+a', 'type again'])
  })

  it('asks before using a control in an app that was not on the plan', async () => {
    const t = await inNotes()
    // The window the list was read from now belongs to another program.
    t.computer.windows[0].path = 'C:\\Apps\\Mail\\mail.exe'
    t.computer.windows[0].product = 'Mail'
    expect(await refused(t.access.click({ control: 2 }))).toMatch(/didn't allow Mail/)
    expect(t.computer.actions).toEqual([])
  })
})

describe('a screen that is always ready (decisions §90.5)', () => {
  it('keeps frames only while a task uses the desktop, after its apps are set', async () => {
    const computer = fakeComputer(someWindows())
    const t = task(computer)
    // Before the plan nothing watches the screen.
    await refused(t.access.screenshot())
    expect(computer.commands).not.toContain('frames')
    t.answers.push(true)
    await t.access.plan('Read the note', ['Notes'])
    expect(computer.watching).toBe(true)
    expect(computer.commands.indexOf('frames')).toBeGreaterThan(computer.commands.indexOf('policy'))
    // The run ends: the frames stop before the list of apps is emptied.
    const before = computer.commands.length
    await computer.host.release('t1')
    expect(computer.watching).toBe(false)
    const after = computer.commands.slice(before)
    expect(after[0]).toBe('frames')
    expect(after).toContain('policy')
  })

  it('gives a step the latest frame instead of taking a screenshot', async () => {
    const computer = fakeComputer(someWindows())
    const t = task(computer)
    t.answers.push(true)
    await t.access.plan('Read the note', ['Notes'])
    const shot = await t.access.screenshot()
    expect(shot.picture.frame).toBe(true)
    expect(shot.picture.data.toString()).toBe('a frame 1')
    expect(computer.commands).not.toContain('screenshot')
    // Looking gives the frame and the numbered controls in one go.
    const seen = await t.access.look()
    expect(seen.picture.frame).toBe(true)
    expect(seen.note).toContain('#2 Button "Save"')
    expect(seen.note).toContain("Only this task's apps are shown")
  })

  it('still looks when the window in front is not one of the task’s, and reads nothing there', async () => {
    const computer = fakeComputer(someWindows())
    const t = task(computer)
    t.answers.push(true)
    await t.access.plan('Read the note', ['Notes'])
    computer.front = 2
    const seen = await t.access.look()
    expect(seen.picture.frame).toBe(true)
    // Mail's controls were not read.
    expect(seen.note).not.toContain('"Send"')
    expect(seen.note).not.toContain('"To"')
  })

  it('goes on with screenshots when the helper keeps no frames, and keeps none in the virtual machine', async () => {
    const old = fakeComputer(someWindows())
    old.noFrames = true
    const t = task(old)
    t.answers.push(true)
    await t.access.plan('Read the note', ['Notes'])
    const shot = await t.access.screenshot()
    expect(shot.picture.frame).toBeUndefined()
    expect(old.commands).toContain('screenshot')
    // Inside the virtual machine answers travel as files, so no frame is ever asked for.
    const inside = fakeComputer(someWindows())
    const vm = createComputerHost({
      helper: () => inside.helper,
      problem: () => null,
      settings: () => inside.settings,
      own: () => [],
      vm: true
    })
    const access = vm.forTask('t9', async () => true)
    await access.plan('', [])
    await access.screenshot()
    expect(inside.commands).not.toContain('frames')
    expect(inside.commands).not.toContain('frame')
    expect(inside.commands).toContain('screenshot')
  })
})

describe('lines through the whole engine (decisions §90.6)', () => {
  let engine: TestEngine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  const plan = { name: 'computer_plan', input: { plan: 'Tidy the note', apps: ['Notes'] } }

  /** Starts a task, approves its plan, then answers each later card from `answers`. */
  async function run(
    replies: string[],
    answers: ('approve' | 'deny')[] = [],
    options: { dataDir?: string } = {}
  ): Promise<{
    computer: FakeComputer
    model: ReturnType<typeof scripted>
    taskId: string
    asked: string[]
  }> {
    const computer = fakeComputer(someWindows())
    const model = scripted([{ toolCalls: [plan] }, ...replies.map((text) => ({ text }))])
    engine = await testEngine({
      fetch: model.fetch,
      folder: tempFolder(),
      computer: computer.host,
      ...(options.dataDir ? { dataDir: options.dataDir } : {})
    })
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'Tidy the note',
      model: MODEL
    })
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
    return { computer, model, taskId, asked }
  }

  const toolMessages = (taskId: string): { name: string; output: string; isError?: boolean }[] =>
    engine!.parts.store
      .listMessages(taskId)
      .map((m) => m.message)
      .filter((m): m is Extract<typeof m, { role: 'tool' }> => m.role === 'tool')

  it('runs each line as the matching call through the permission layer, then shows the screen', async () => {
    const t = await run([
      'screenshot\n',
      'click #2\ntype #1 "March totals"\nkey ctrl+s\n',
      'done "Saved the note"'
    ])
    expect(t.computer.actions).toEqual(['press Save', 'fill Text March totals', 'key ctrl+s'])
    // Each line is a tool call in the activity log, made by the permission layer.
    const activity = (await call(engine!, 'GET', `/v1/tasks/${t.taskId}`)).body.activity as {
      kind: string
      tool: string | null
    }[]
    expect(activity.filter((a) => a.kind === 'tool').map((a) => a.tool)).toEqual([
      'computer_plan',
      // The screen right after the plan (decisions §105), then the model's own `screenshot`.
      'computer_look',
      'computer_look',
      'computer_click',
      'computer_type',
      'computer_key',
      'computer_look'
    ])
    // The model is told which lines ran, with the screen and its numbered controls after them.
    const last = toolMessages(t.taskId).at(-1)!
    expect(last.name).toBe('computer_look')
    expect(last.output).toMatch(/click #2.*ran/)
    expect(last.output).toMatch(/key ctrl\+s.*ran/)
    expect(last.output).toContain('#2 Button "Save"')
    const task = (await call(engine!, 'GET', `/v1/tasks/${t.taskId}`)).body.task
    expect(task.status).toBe('done')
    const messages = engine!.parts.store.listMessages(t.taskId).map((m) => m.message)
    expect(messages.at(-1)).toMatchObject({ role: 'assistant', text: 'Saved the note' })
    // The model was told how to write lines only once its plan was approved.
    const systemOf = (n: number): string =>
      JSON.stringify((t.model.requests[n].body['messages'] as unknown[])[0])
    expect(systemOf(0)).not.toContain('click #N')
    expect(systemOf(1)).toContain('click #N')
  })

  it('stops the turn at a refused line: the rest is not run and the model is told', async () => {
    // "Delete note" is a final step: its card is answered no.
    const t = await run(
      ['screenshot\n', 'click #3\nkey ctrl+s\nclick #2\n', 'I stopped.'],
      ['deny']
    )
    expect(t.asked[1]).toMatch(/Delete note/)
    expect(t.computer.actions).toEqual([])
    const tools = toolMessages(t.taskId)
    const click = tools.find((m) => m.name === 'computer_click')!
    expect(click.isError).toBe(true)
    expect(click.output).toMatch(/didn't approve "Delete note"/)
    // The lines after it never became calls.
    expect(tools.filter((m) => m.name === 'computer_key')).toHaveLength(0)
    const last = tools.at(-1)!
    expect(last.output).toMatch(/key ctrl\+s.*not run/)
    expect(last.output).toMatch(/click #2.*not run/)
  })

  it('stops the turn at any card, also one the user says yes to', async () => {
    const t = await run(
      ['screenshot\n', 'click #3\nkey ctrl+s\n', 'The note is deleted.'],
      ['approve']
    )
    // The approved final step ran; the line after it did not.
    expect(t.computer.actions).toEqual(['press Delete note'])
    expect(toolMessages(t.taskId).at(-1)!.output).toMatch(/key ctrl\+s.*not run/)
  })

  it('stops the turn at a line it cannot read', async () => {
    const t = await run(['screenshot\n', 'click #2\nnow press Delete\nkey delete\n', 'Stopped.'])
    expect(t.computer.actions).toEqual(['press Save'])
    const last = toolMessages(t.taskId).at(-1)!.output
    expect(last).toMatch(/now press Delete/)
    expect(last).toMatch(/key delete.*not run/)
  })

  it('refuses #N that isn’t in the last list, and runs nothing after it', async () => {
    const t = await run(['click #99\nkey ctrl+s\n', 'Stopped.'])
    expect(t.computer.actions).toEqual([])
    const click = toolMessages(t.taskId).find((m) => m.name === 'computer_click')!
    expect(click.isError).toBe(true)
    expect(click.output).toMatch(/no control #99 in the last list/)
  })

  it('runs no line before the plan is approved, and none of a reply that mixes words and lines', async () => {
    const computer = fakeComputer(someWindows())
    const model = scripted([{ text: 'click 25 10\nkey ctrl+s\n' }])
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Save it', model: MODEL })
    await until(() => !engine!.parts.runtime.isRunning(body.task.id), 20_000)
    // Without a plan the text is only an answer.
    expect(computer.actions).toEqual([])
    expect(computer.commands).not.toContain('click')
    await engine.close()
    engine = null
    const t = await run(['I will save it.\nkey ctrl+s\n', 'Saved?'])
    expect(t.computer.actions).toEqual([])
    expect(toolMessages(t.taskId).at(-1)!.output).toMatch(/nothing was run/i)
  })

  it('does not run tool calls of a reply that already ran lines', async () => {
    const computer = fakeComputer(someWindows())
    const model = scripted([
      { toolCalls: [plan] },
      { text: 'screenshot\n' },
      { text: 'click #2\n', toolCalls: [{ name: 'computer_key', input: { keys: 'delete' } }] },
      { text: 'Done.' }
    ])
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Tidy', model: MODEL })
    const taskId = body.task.id as string
    const card = await until(
      () => engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0],
      10_000
    )
    await call(engine, 'POST', `/v1/approvals/${card.id}`, { answer: 'approve' })
    await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)
    expect(computer.actions).toEqual(['press Save'])
    const key = toolMessages(taskId).find((m) => m.name === 'computer_key')!
    expect(key.isError).toBe(true)
    expect(key.output).toMatch(/Not run: this reply already ran command lines/)
  })

  it('keeps frames in memory only: sent to the model, never in the database or on disk', async () => {
    const dataDir = tempFolder('titan117-frames-')
    const t = await run(['screenshot\n', 'click #2\n', 'done "Saved"'], [], { dataDir })
    expect(t.computer.framesTaken).toBeGreaterThanOrEqual(2)
    const frame = (n: number): string => Buffer.from(`a frame ${n}`).toString('base64')
    // The model got the frames as pictures.
    const sent = JSON.stringify(t.model.requests.map((r) => r.body))
    expect(sent).toContain(frame(1))
    expect(sent).toContain(frame(2))
    // Not in the table of pictures (the click's small picture for the activity log is).
    const kept = engine!.parts.db
      .prepare('select data from chat_pictures where task_id = ?')
      .all(t.taskId) as { data: Buffer }[]
    expect(kept.map((row) => Buffer.from(row.data).toString())).toEqual(['crop 50,20'])
    await engine!.close()
    engine = null
    // And in no file of the data folder, as bytes or as base64.
    const files: string[] = []
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name)
        if (statSync(path).isDirectory()) walk(path)
        else files.push(path)
      }
    }
    walk(dataDir)
    expect(files.length).toBeGreaterThan(0)
    for (const file of files) {
      const bytes = readFileSync(file)
      for (const n of [1, 2, 3]) {
        expect(bytes.includes(Buffer.from(`a frame ${n}`)), file).toBe(false)
        expect(bytes.includes(Buffer.from(frame(n))), file).toBe(false)
      }
    }
  })

  it('asks before a line acts in a window that is not approved: a no stops the turn', async () => {
    // Mail is not on the plan; it is brought in front, where the model clicks.
    const computer = fakeComputer(someWindows())
    computer.windows[1].rect = [0, 0, 800, 600]
    computer.windows[0].rect = [3000, 3000, 10, 10]
    const model = scripted([
      { toolCalls: [plan] },
      { text: 'click 50 20\nkey ctrl+a\n' },
      { text: 'Stopped.' }
    ])
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Tidy', model: MODEL })
    const taskId = body.task.id as string
    const first = await until(
      () => engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0],
      10_000
    )
    await call(engine, 'POST', `/v1/approvals/${first.id}`, { answer: 'approve' })
    const second = await until(
      () => engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0],
      10_000
    )
    expect(second.summary).toMatch(/Mail/)
    await call(engine, 'POST', `/v1/approvals/${second.id}`, { answer: 'deny' })
    await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)
    expect(computer.actions).toEqual([])
    expect(computer.commands).not.toContain('crop')
    expect(toolMessages(taskId).at(-1)!.output).toMatch(/key ctrl\+a.*not run/)
  })
})
