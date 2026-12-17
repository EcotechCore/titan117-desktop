// Recording and replaying steps in a desktop app (feature 8.6; decisions §89.9):
// steps by control names, the saved password that is never recorded, replay
// without AI through UI Automation, final steps that ask, and the notice
// before a scheduled replay.
import { afterEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  appLoginKey,
  checkRecording,
  describeStep,
  stepsFromDesktopEvents,
  type DesktopEvent,
  type Recording
} from '../src/engine/lib/automation/recorder'
import type { DesktopReplayHooks } from '../src/engine/lib/computer/service'
import { fakeComputer, someWindows, type FakeComputer } from './fakes'
import { SiteLogins } from '../src/main/lib/site-logins'
import { appLoginChoices, appLoginRows } from '../src/renderer/src/recordings-lib'
import { appLoginFile, isAppLogin } from '../src/shared/app-logins'
import { call, MODEL, scripted, tempFolder, testEngine, until, type TestEngine } from './helpers'

const NOTES = { path: 'C:\\Apps\\Notes\\notes.exe', name: 'Notes' }

const refused = async (work: Promise<unknown>): Promise<string> => {
  try {
    await work
  } catch (error) {
    return (error as Error).message
  }
  return ''
}

function recording(steps: unknown[], more: Record<string, unknown> = {}): Recording {
  return checkRecording(
    { name: 'tidy-notes', title: 'Tidy notes', app: NOTES, steps, ...more },
    'you'
  )
}

function hooks(more: Partial<DesktopReplayHooks> = {}): DesktopReplayHooks {
  return { login: () => null, pause: async () => undefined, ...more }
}

function setUp(): { computer: FakeComputer; cards: string[]; answers: boolean[] } {
  const computer = fakeComputer(someWindows())
  return { computer, cards: [], answers: [] }
}

describe('a desktop recording (decisions §89.9)', () => {
  it('turns what the user did into steps, and never holds a password', () => {
    const text = { name: 'Text', kind: 'Edit', id: 'body', index: 0, window: 'Notes' }
    const events: DesktopEvent[] = [
      { kind: 'click', target: text },
      { kind: 'fill', target: text, value: 'Hello' },
      { kind: 'fill', target: { name: 'Password', kind: 'Edit' }, secret: true },
      { kind: 'press', key: 'Enter' },
      { kind: 'click', target: { name: 'Save', kind: 'Button' } },
      // A control with no id and no name can't be found again: it isn't a step.
      { kind: 'click', target: { kind: 'Pane' } }
    ]
    const steps = stepsFromDesktopEvents(events, NOTES)
    expect(steps.map(describeStep)).toEqual([
      'Fill the edit "Text" with "Hello"',
      'Fill the edit "Password" with the saved password for this app',
      'Press Enter',
      'Click the button "Save"'
    ])
    expect(JSON.stringify(steps)).not.toContain('hunter2')
    const saved = recording(steps)
    expect(saved.app).toEqual(NOTES)
    expect(saved.url).toBe('')
    // The control is remembered several ways.
    expect(saved.steps[0]).toMatchObject({ target: text })
    expect(saved.steps[1]).toMatchObject({
      action: 'fill_login',
      field: 'password',
      site: appLoginKey(NOTES.path)
    })
  })

  it('takes only the steps a desktop app has, and a program for its app', () => {
    const click = { action: 'click', target: { name: 'Save', kind: 'Button' } }
    expect(() => recording([{ action: 'goto', url: 'https://example.com' }])).toThrow(
      /in a desktop app the action is one of/
    )
    expect(() =>
      checkRecording({ name: 'x', app: { path: 'notes' }, steps: [click] }, 'you')
    ).toThrow(/names the program/)
    expect(recording([click], { ai: true }).ai).toBe(true)
    // "With AI" belongs to desktop recordings only.
    expect(
      checkRecording({ name: 'x', url: 'https://example.com', steps: [click], ai: true }, 'you').ai
    ).toBeUndefined()
  })

  it('keeps an app’s saved password under a name the keychain takes', () => {
    expect(appLoginKey('C:\\Program Files\\My App\\My_App 2.exe')).toBe('my-app-2-exe.desktop-app')
    expect(appLoginKey(NOTES.path)).toBe('notes-exe.desktop-app')
  })
})

describe('replaying it without AI (decisions §89.9)', () => {
  it('uses each control through UI Automation, without the mouse', async () => {
    const { computer } = setUp()
    const access = computer.host.forTask('t1', async () => true)
    const seen: string[] = []
    const result = await access.replay(
      recording(
        [
          { action: 'fill', target: { name: 'Text', kind: 'Edit' }, value: 'Hello {{who}}' },
          { action: 'click', target: { name: 'Save', kind: 'Button' } }
        ],
        { variables: [{ name: 'who', label: 'Who', default: 'world' }] }
      ),
      hooks({ values: { who: 'Ana' }, onStep: (i, text) => void seen.push(`${i}. ${text}`) })
    )
    expect(result).toMatchObject({ passed: true, done: 2, failedStep: null })
    expect(computer.actions).toEqual(['fill Text Hello Ana', 'press Save'])
    expect(seen).toHaveLength(2)
    // Nothing was hidden and the user's own mouse wasn't watched: no click was needed.
    expect(computer.commands).not.toContain('hide')
    expect(computer.commands).not.toContain('notice')
    // The bar showed while it ran, and the desktop is free again.
    expect(computer.using).toEqual([true, false])
  })

  it('clicks a control UI Automation can’t use, and from then on hides the other windows', async () => {
    const { computer } = setUp()
    computer.windows[0].controls.find((c) => c.name === 'Save')!.noPattern = true
    const access = computer.host.forTask('t1', async () => true)
    const result = await access.replay(
      recording([{ action: 'click', target: { name: 'Save', kind: 'Button' } }]),
      hooks()
    )
    expect(result.passed).toBe(true)
    expect(computer.actions).toEqual(['click 50,20'])
    expect(computer.commands).toContain('hide')
  })

  it('asks before a final step every time, and stops when the user says no', async () => {
    const { computer } = setUp()
    const cards: string[] = []
    const access = computer.host.forTask('t1', async (summary) => {
      cards.push(summary)
      return false
    })
    const stopped = await refused(
      access.replay(
        recording([
          { action: 'click', target: { name: 'Save', kind: 'Button' } },
          { action: 'click', target: { name: 'Delete note', kind: 'Button' } }
        ]),
        hooks()
      )
    )
    expect(cards).toHaveLength(1)
    expect(cards[0]).toMatch(/Click "Delete note" in Notes\? This is a final step of the recording/)
    expect(stopped).toMatch(/didn't approve "Delete note"/)
    expect(computer.actions).toEqual(['press Save'])
    expect(computer.using).toEqual([true, false])
  })

  it('fills the saved password only into a password field, and never types one', async () => {
    const { computer } = setUp()
    const access = computer.host.forTask('t1', async () => true)
    const key = appLoginKey(NOTES.path)
    const login = (asked: string): { username: string; password: string } | null =>
      asked === key ? { username: '', password: 'hunter2' } : null
    const password = { action: 'fill_login', target: { name: 'Password', kind: 'Edit' } }
    const ok = await access.replay(recording([password]), hooks({ login }))
    expect(ok.passed).toBe(true)
    expect(computer.actions).toEqual(['fill Password with the saved password'])
    // The field is no longer a password field: nothing is typed.
    const wrong = await access.replay(
      recording([{ action: 'fill_login', target: { name: 'Text', kind: 'Edit' } }]),
      hooks({ login })
    )
    expect(wrong).toMatchObject({ passed: false, failedStep: 1 })
    expect(wrong.error).toMatch(/isn't a password field/)
    // A plain fill never goes into a password field.
    const typed = await access.replay(
      recording([{ action: 'fill', target: { name: 'Password', kind: 'Edit' }, value: 'x' }]),
      hooks({ login })
    )
    expect(typed.error).toMatch(/only the saved password/)
    // No saved password: it says where to add one.
    const none = await access.replay(recording([password]), hooks())
    expect(none.error).toMatch(/no saved password for Notes.*Saved logins, Desktop apps/)
    expect(JSON.stringify(computer.actions)).not.toContain('hunter2')
  })

  it('says which step broke and why', async () => {
    const { computer } = setUp()
    const access = computer.host.forTask('t1', async () => true)
    const result = await access.replay(
      recording([
        { action: 'click', target: { name: 'Save', kind: 'Button' } },
        { action: 'click', target: { name: 'Export', kind: 'Button' } }
      ]),
      hooks()
    )
    expect(result).toMatchObject({ passed: false, done: 1, failedStep: 2 })
    expect(result.error).toMatch(/Couldn't find "Export"/)
  })

  it('replays only in an app Titan may click and type in', async () => {
    const { computer } = setUp()
    const access = computer.host.forTask('t1', async () => true)
    const save = { action: 'click', target: { name: 'Reload', kind: 'Button' } }
    const inBrowser = checkRecording(
      {
        name: 'in-chrome',
        app: { path: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', name: 'Chrome' },
        steps: [save]
      },
      'you'
    )
    expect(await refused(access.replay(inBrowser, hooks()))).toMatch(/view only/)
    const inTerminal = checkRecording(
      {
        name: 'in-cmd',
        app: { path: 'C:\\Windows\\System32\\cmd.exe', name: 'cmd' },
        steps: [save]
      },
      'you'
    )
    expect(await refused(access.replay(inTerminal, hooks()))).toMatch(/never used by Titan117/)
    expect(computer.actions).toEqual([])
  })

  it('shows a ten-second notice before a scheduled replay, which Cancel ends', async () => {
    const { computer } = setUp()
    const access = computer.host.forTask('t1', async () => true)
    const steps = [{ action: 'click', target: { name: 'Save', kind: 'Button' } }]
    await access.replay(recording(steps), hooks({ notice: true }))
    expect(computer.actions).toEqual(['notice Titan is about to use Notes 10s', 'press Save'])
    computer.actions.length = 0
    computer.cancelNotice = true
    expect(await refused(access.replay(recording(steps), hooks({ notice: true })))).toMatch(
      /cancelled it on the notice/
    )
    expect(computer.actions).toEqual(['notice Titan is about to use Notes 10s'])
  })

  it('waits while the laptop is locked', async () => {
    const { computer } = setUp()
    const access = computer.host.forTask('t1', async () => true)
    computer.locked = true
    let done = false
    const running = access
      .replay(recording([{ action: 'click', target: { name: 'Save', kind: 'Button' } }]), hooks())
      .then(() => (done = true))
    await new Promise((r) => setTimeout(r, 80))
    expect(done).toBe(false)
    expect(computer.actions).toEqual([])
    computer.locked = false
    await running
    expect(computer.actions).toEqual(['press Save'])
  })
})

describe('recording in a desktop app (decisions §89.9)', () => {
  it('offers only the apps a replay could use', async () => {
    const { computer } = setUp()
    const apps = await computer.host.recorder.apps()
    expect(apps.map((a) => a.name)).toContain('Notes')
    expect(apps.map((a) => a.name)).not.toContain('Google Chrome')
    expect(apps.every((a) => !/cmd|powershell|terminal/i.test(a.path))).toBe(true)
  })

  it('keeps what the helper reports until it is stopped, one recording at a time', async () => {
    const { computer } = setUp()
    const { recorder } = computer.host
    expect(await refused(recorder.start('C:\\Windows\\System32\\cmd.exe'))).toMatch(/never used/)
    const session = await recorder.start(NOTES.path)
    expect(session.app).toBe('Notes')
    expect(computer.actions).toEqual(['record Recording Notes'])
    expect(await refused(recorder.start(NOTES.path))).toMatch(/already being made/)
    // No task uses the desktop while a recording is made.
    const access = computer.host.forTask('t1', async () => true)
    expect(await refused(access.plan('Tidy up', ['Notes']))).toMatch(/recording is being made/)
    computer.emit({
      event: 'recorded',
      why: '',
      kind: 'click',
      target: { name: 'Save', kind: 'Button' }
    } as never)
    let told = 0
    recorder.onStopped(() => told++)
    // "Stop and save" on the bar: nothing more is recorded, and the window is told.
    computer.emit({ event: 'record-stop', why: 'button' })
    await new Promise((r) => setTimeout(r, 10))
    expect(told).toBe(1)
    expect(recorder.session()?.stopped).toBe(true)
    computer.emit({ event: 'recorded', why: '', kind: 'press', key: 'Enter' } as never)
    const { app, events } = await recorder.stop()
    expect(app).toEqual(NOTES)
    expect(events).toEqual([{ kind: 'click', target: { name: 'Save', kind: 'Button' } }])
    expect(recorder.session()).toBeNull()
  })
})

describe('desktop recordings in the app (decisions §89.9)', () => {
  let engine: TestEngine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })
  const steps = [
    { action: 'fill', target: { name: 'Text', kind: 'Edit' }, value: 'Hello' },
    { action: 'click', target: { name: 'Delete note', kind: 'Button' } }
  ]

  it('records in an app from the window, saves it beside the browser ones, and replays it', async () => {
    const computer = fakeComputer(someWindows())
    engine = await testEngine({ computer: computer.host })
    const apps = await call(engine, 'POST', '/v1/automations/record-apps', {})
    expect(apps.body.apps).toContainEqual(NOTES)
    await call(engine, 'POST', '/v1/automations/record-start', { app: NOTES.path })
    const during = await call(engine, 'GET', '/v1/automations')
    expect(during.body.appSession).toMatchObject({ app: 'Notes', stopped: false })
    for (const s of steps)
      computer.emit({
        event: 'recorded',
        why: '',
        kind: s.action,
        target: s.target,
        ...('value' in s ? { value: s.value } : {})
      } as never)
    const stopped = await call(engine, 'POST', '/v1/automations/record-stop', {
      name: 'tidy-notes',
      title: 'Tidy notes'
    })
    expect(stopped.status).toBe(200)
    const saved = stopped.body.recordings.find((r: { name: string }) => r.name === 'tidy-notes')
    expect(saved).toMatchObject({ app: NOTES, url: '' })
    expect(saved.stepsText).toEqual([
      'Fill the edit "Text" with "Hello"',
      'Click the button "Delete note"'
    ])
    // The window marks the step that will stop for the user.
    expect(saved.asks).toEqual([null, 'final'])
    expect(stopped.body.appSession).toBeNull()

    computer.actions.length = 0
    const run = await call(engine, 'POST', '/v1/automations/recording-run', { name: 'tidy-notes' })
    const taskId: string = run.body.task.id
    // The click on Run was the OK for the replay; only the final step asks, on the laptop.
    const approval = await until(
      () => engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0]
    )
    expect(approval.summary).toMatch(/Click "Delete note" in Notes\? This is a final step/)
    expect(computer.actions).toEqual(['fill Text Hello'])
    await call(engine, 'POST', `/v1/approvals/${approval.id}`, { answer: 'approve' })
    await engine.parts.runtime.settled(taskId)
    expect(computer.actions).toEqual(['fill Text Hello', 'press Delete note'])
    // No model was called, and the run is kept step by step.
    expect(engine.parts.store.getTask(taskId)).toMatchObject({
      status: 'done',
      agent: 'Recorder',
      model: 'none'
    })
    const after = await call(engine, 'GET', '/v1/automations')
    const runs = after.body.recordings.find((r: { name: string }) => r.name === 'tidy-notes').runs
    expect(runs[0]).toMatchObject({ status: 'passed', done: 2, total: 2 })
  })

  it('on a schedule: the notice first, and never from a chat', async () => {
    const computer = fakeComputer(someWindows())
    engine = await testEngine({ computer: computer.host })
    await call(engine, 'POST', '/v1/automations/recording-save', {
      recording: { name: 'save-notes', app: NOTES, steps: [steps[0]] }
    })
    const { runtime, store } = engine.parts
    const replay = (from: 'automation' | 'chat'): string => {
      const task = runtime.runDirect({
        title: 'Replay',
        agent: 'Recorder',
        text: 'Replay the recording "save-notes".',
        call: { name: 'recording_run', input: { name: 'save-notes' } },
        allow: ['recording_run']
      })
      store.markStartedFrom(task.id, from)
      return task.id
    }
    await runtime.settled(replay('automation'))
    expect(computer.actions).toEqual(['notice Titan is about to use Notes 10s', 'fill Text Hello'])
    computer.actions.length = 0
    const chat = replay('chat')
    await runtime.settled(chat)
    expect(computer.actions).toEqual([])
    const said = store
      .listMessages(chat)
      .map(({ message }) => (message.role === 'tool' ? message.output : ''))
      .join('\n')
    expect(said).toMatch(/can’t be used in a task started from a chat/)
  })

  it('replays with AI when the user chose that: a task with the steps as instructions', async () => {
    const computer = fakeComputer(someWindows())
    const model = scripted([{ text: 'Done.' }])
    engine = await testEngine({ fetch: model.fetch, computer: computer.host })
    await call(engine, 'PUT', '/v1/settings', { defaultModel: MODEL })
    await call(engine, 'POST', '/v1/automations/recording-save', {
      recording: { name: 'tidy-notes', app: NOTES, steps, ai: true }
    })
    const run = await call(engine, 'POST', '/v1/automations/recording-run', { name: 'tidy-notes' })
    const taskId: string = run.body.task.id
    await engine.parts.runtime.settled(taskId)
    const first = engine.parts.store.listMessages(taskId)[0].message
    expect(first.role === 'user' && first.text).toMatch(
      /with computer use[\s\S]*1\. Fill the edit "Text" with "Hello"[\s\S]*2\. Click the button "Delete note"/
    )
    expect(engine.parts.store.getTask(taskId)?.model).toBe(MODEL)
    // Nothing was replayed by control names.
    expect(computer.actions).toEqual([])
  })
})

describe('Saved logins → Desktop apps (decisions §89.17)', () => {
  const keychain = {
    encrypt: (text: string) => Buffer.from(text, 'utf8').reverse(),
    decrypt: (data: Buffer) => Buffer.from(data).reverse().toString('utf8')
  }
  const EXCEL = { path: 'C:\\Program Files\\Office\\EXCEL.EXE', name: 'Microsoft Excel' }
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  const signIn = (app: { path: string; name: string }, title: string, missing: boolean) => ({
    title,
    app,
    steps: [
      {
        action: 'fill_login' as const,
        target: { name: 'Password', kind: 'Edit' },
        field: 'password' as const,
        site: appLoginKey(app.path)
      }
    ],
    missingLogins: missing ? [appLoginKey(app.path)] : []
  })

  it('names each app, apart from the website logins, and says which recordings use it', () => {
    const saved = [
      { site: 'portal.example', username: 'ana', profile: 'default' },
      { site: appLoginKey(NOTES.path), username: 'Work account', profile: 'default' },
      { site: 'ledger-exe.desktop-app', username: 'Ledger', profile: 'default' }
    ]
    const rows = appLoginRows({
      saved,
      recordings: [signIn(NOTES, 'Open my notes', false)],
      open: []
    })
    expect(rows).toEqual([
      // No recording and no open window names it: its program file does.
      {
        key: 'ledger-exe.desktop-app',
        name: 'ledger.exe',
        label: 'Ledger',
        profile: 'default',
        usedBy: []
      },
      {
        key: 'notes-exe.desktop-app',
        name: 'Notes',
        label: 'Work account',
        profile: 'default',
        usedBy: ['Open my notes']
      }
    ])
    expect(JSON.stringify(rows)).not.toContain('portal.example')
    expect(isAppLogin('portal.example')).toBe(false)
    expect(appLoginFile('my-app-2-exe.desktop-app')).toBe('my-app-2.exe')
  })

  it('offers the apps a recording waits for first, then the open ones, never one that has a password', () => {
    const choices = appLoginChoices({
      saved: [{ site: appLoginKey(NOTES.path), username: 'Notes', profile: 'default' }],
      recordings: [signIn(NOTES, 'Open my notes', false), signIn(EXCEL, 'Fill the sheet', true)],
      open: [NOTES, { path: 'C:\\Apps\\Mail\\mail.exe', name: 'Mail' }]
    })
    expect(choices).toEqual([
      { key: 'excel-exe.desktop-app', name: 'Microsoft Excel', needed: true },
      { key: 'mail-exe.desktop-app', name: 'Mail', needed: false }
    ])
  })

  it('adds, changes and removes an app’s password in the keychain, and never hands it back', () => {
    const dir = tempFolder('titan117-app-logins-')
    const logins = new SiteLogins(dir, keychain)
    const key = appLoginKey(EXCEL.path)
    // Add.
    expect(logins.set(key, 'Microsoft Excel', 'first-not-real')).toEqual({ ok: true })
    expect(logins.saved()).toEqual([{ site: key, username: 'Microsoft Excel', profile: 'default' }])
    // Change: the same app, a new password; still one entry.
    expect(logins.set(key, 'Microsoft Excel', 'second-not-real')).toEqual({ ok: true })
    expect(logins.saved()).toHaveLength(1)
    expect(new SiteLogins(dir, keychain).all()[key].password).toBe('second-not-real')
    // What the window gets never has a password, and the file isn't readable as text.
    expect(JSON.stringify(logins.saved())).not.toMatch(/not-real/)
    expect(readFileSync(join(dir, 'site-logins.bin'), 'utf8')).not.toMatch(/not-real/)
    // Remove.
    expect(logins.remove(key)).toBe(true)
    expect(logins.saved()).toEqual([])
    expect(new SiteLogins(dir, keychain).all()).toEqual({})
    // Without a keychain nothing is kept at all.
    expect(new SiteLogins(dir, null).set(key, 'Microsoft Excel', 'x').ok).toBe(false)
  })
})
