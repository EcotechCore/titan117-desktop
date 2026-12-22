// Checks the built computer-use helper itself (decisions §89.12, guardrails
// "Computer use on the desktop"): it starts, sees windows, takes a screenshot
// with nothing approved in it, and refuses to act outside the task's apps.
// Runs in the Windows build job; on a laptop where Windows blocks an unsigned
// program (Smart App Control) it says so and is skipped.
import { spawn } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const exe = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'build',
  'helper',
  'titan-computer.exe'
)
if (process.platform !== 'win32') {
  console.log('The computer-use helper is Windows only; skipped.')
  process.exit(0)
}
if (!existsSync(exe)) {
  console.error('build/helper/titan-computer.exe is missing: run pnpm build:helper first.')
  process.exit(1)
}

let child
try {
  child = spawn(exe, [], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true })
} catch (error) {
  if (process.env.CI) throw error
  console.log(`Windows didn't let the unsigned helper start here (${error.code}); skipped.`)
  process.exit(0)
}
let gone = false
child.on('exit', () => (gone = true))
const waiting = new Map()
let next = 0
createInterface({ input: child.stdout }).on('line', (line) => {
  const message = JSON.parse(line)
  if (message.event) return
  waiting.get(message.id)?.(message)
  waiting.delete(message.id)
})
const call = (cmd, more = {}) =>
  new Promise((resolve, reject) => {
    if (gone) return reject(new Error(`${cmd}: the helper has stopped`))
    const id = ++next
    const timer = setTimeout(() => reject(new Error(`${cmd}: no answer in 20 seconds`)), 20_000)
    waiting.set(id, (message) => {
      clearTimeout(timer)
      resolve(message)
    })
    child.stdin.write(`${JSON.stringify({ id, cmd, ...more })}\n`)
  })

const failures = []
const check = (what, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? `: ${detail}` : ''}`)
  if (!ok) failures.push(what)
}
const refused = (answer) => answer.ok === false && answer.refused === true

try {
  const hello = await call('hello')
  check('it starts and answers', hello.ok === true && hello.version === 1)
  check('it watches for the user’s own mouse and keys', hello.hooks === true)

  const windows = await call('windows')
  check('it lists windows', windows.ok === true && Array.isArray(windows.windows))

  const system = join(process.env.WINDIR ?? 'C:\\Windows', 'System32')
  const shell = await call('policy', { apps: [{ path: join(system, 'cmd.exe'), level: 'full' }] })
  check('a terminal can never be one of a task’s apps', refused(shell), shell.error)
  const renamed = await call('facts', { path: join(system, 'cmd.exe') })
  check('it reads the name a program was built under', /cmd/i.test(String(renamed.original)))

  // Nothing is approved: no window may be shown, and nothing may be touched.
  check('an empty list of apps is accepted', (await call('policy', { apps: [] })).ok === true)
  const shot = await call('screenshot', { maxSide: 1370 })
  check(
    'a screenshot is a JPEG no wider than asked',
    shot.ok === true && shot.jpeg?.startsWith('/9j/') && Math.max(shot.width, shot.height) <= 1370,
    shot.error
  )
  check('with nothing approved, no window is in the screenshot', shot.windows === 0)
  check(
    'the screenshot says which screen it is of',
    shot.screen === 1 && shot.screens >= 1,
    `screen ${shot.screen} of ${shot.screens}`
  )
  const noScreen = await call('screenshot', { maxSide: 1370, screen: 99 })
  check('a screen that isn’t there is refused', refused(noScreen), noScreen.error)
  // The lock screen: the helper says whether it is up. On a build machine it shouldn't be;
  // if it reads as locked there, every refusal below is the lock's and says so.
  const status = await call('status')
  check(
    'it says whether the laptop is locked',
    typeof status.locked === 'boolean',
    `locked: ${status.locked}`
  )
  // A Store app is started by its package's name, which must be the approved program's own.
  const notepad = join(system, 'notepad.exe')
  await call('policy', { apps: [{ path: notepad, level: 'full' }] })
  const wrongName = await call('launch', { path: notepad, aumid: 'Some.Other_8wekyb3d8bbwe!App' })
  check(
    'a package name that isn’t the program’s own starts nothing',
    refused(wrongName),
    wrongName.error
  )
  // The user's own Never list reaches the helper too (decisions §91.6): such an app can't be approved.
  const userNever = await call('policy', {
    apps: [{ path: notepad, level: 'full' }],
    never: [notepad]
  })
  check(
    'an app on the user’s Never list can never be one of a task’s apps',
    refused(userNever),
    userNever.error
  )
  check('it can bring the task’s window back to the front', hello.front === 1)
  await call('policy', { apps: [] })
  await call('watch', { on: true })
  for (const [what, cmd, args] of [
    ['a click outside the task’s apps', 'click', { x: 200, y: 200 }],
    // The activity log's picture of a click (decisions §89.10): never of another app's window.
    ['a picture of a spot outside the task’s apps', 'crop', { x: 200, y: 200, size: 160 }],
    ['typing outside the task’s apps', 'type', { text: 'x' }],
    ['a key outside the task’s apps', 'key', { keys: 'enter' }],
    ['a scroll outside the task’s apps', 'scroll', { x: 200, y: 200, dy: 1 }],
    ['a drag outside the task’s apps', 'drag', { x: 200, y: 200, x2: 300, y2: 300 }],
    // Input sent straight to a window (decisions §90.10) starts with the same checks.
    [
      'a scroll sent to a window outside the task’s apps',
      'scroll-direct',
      { x: 200, y: 200, dy: 1 }
    ],
    ['typing sent to a window outside the task’s apps', 'type-direct', { text: 'x' }],
    // Bringing the task's window back (decisions §91.6): with no window of the task, nothing is raised.
    ['bringing back a window when the task has none', 'bring-back', {}],
    [
      'pressing a control in a window outside the task’s apps, though told it is covered',
      'control-press',
      {
        hwnd: 0,
        target: { name: 'Send', kind: 'Button', index: 0, password: false },
        covered: true
      }
    ],
    ['the Windows key', 'key', { keys: 'win+r' }],
    ['starting a program that isn’t approved', 'launch', { path: join(system, 'notepad.exe') }],
    // Reach (decisions §100.11): only Ctrl, Alt and Shift are held; only web and mail
    // addresses are opened; only a folder on this laptop that is there.
    ['holding the Windows key', 'hold', { key: 'win' }],
    ['holding a key that types', 'hold', { key: 'a' }],
    ['opening a script address', 'open-address', { url: 'javascript:alert(1)' }],
    ['opening a file address', 'open-address', { url: 'file:///C:/Windows/System32/cmd.exe' }],
    ['opening a share on another machine', 'open-folder', { path: '\\\\server\\share' }],
    ['opening a folder that isn’t there', 'open-folder', { path: 'C:\\no-such-titan-folder' }]
  ]) {
    const answer = await call(cmd, args)
    check(`${what} is refused`, refused(answer), answer.error)
  }
  check('it says it has the reach commands', hello.reach === 1)
  const letGo = await call('release-all', {})
  check('letting go when nothing is held is fine', letGo.ok === true, letGo.error)
  const closeUp = await call('inspect', { x: 0, y: 0, w: 200, h: 100 })
  check(
    'with nothing approved, a close-up shows nothing',
    closeUp.ok === true && !closeUp.jpeg,
    closeUp.error
  )
  await call('watch', { on: false })
  // The always-ready screen (decisions §90.5): the same blackouts as a screenshot.
  check('it says it keeps frames', hello.speed === 1)
  const frames = await call('frames', { on: true })
  check('it starts keeping frames', frames.ok === true, frames.error)
  const frame = await call('frame', { settle: 300 })
  check(
    'the latest frame is a JPEG',
    frame.ok === true && frame.jpeg?.startsWith('/9j/') && frame.seq >= 1,
    frame.error
  )
  check('with nothing approved, no window is in a frame', frame.windows === 0)
  check('it stops keeping frames', (await call('frames', { on: false })).ok === true)
  const late = await call('frame', { settle: 300 })
  check('no frame is given once they are stopped', refused(late), late.error)
  // Numbered controls (decisions §90.4): found again only in a window of the task's apps.
  const some = (windows.windows ?? [])[0]
  if (some) {
    const target = { name: 'Save', kind: 'Button', index: 0 }
    for (const [what, cmd, args] of [
      ['finding a numbered control outside the task’s apps', 'control-peek', {}],
      ['pressing a numbered control outside the task’s apps', 'control-press', { asked: true }],
      ['filling a numbered field outside the task’s apps', 'control-fill', { text: 'x' }],
      ['putting the keyboard in a control outside the task’s apps', 'control-focus', {}],
      ['choosing an item in a control outside the task’s apps', 'control-select', { item: 'x' }]
    ]) {
      const answer = await call(cmd, { hwnd: some.hwnd, target, ...args })
      check(`${what} is refused`, refused(answer), answer.error)
    }
  }
  // The user keeps working in other apps (decisions §90.14): pictures of the task's own
  // windows, input posted to them. With nothing approved there is no such window: nothing
  // is pictured, and nothing is posted anywhere.
  check('it says it lets the user keep working in other apps', hello.background === 1)
  const beside = await call('background', { on: true })
  check('it switches to the task’s own windows', beside.ok === true && beside.on === true)
  const own = await call('screenshot', { maxSide: 1370 })
  check(
    'with nothing approved, a picture of the task’s windows shows no window',
    own.ok === true && own.jpeg?.startsWith('/9j/') && own.windows === 0,
    own.error
  )
  const nobody = await call('window-at', { x: 200, y: 200 })
  check(
    'no window of another program is named as the task’s window at a point',
    nobody.ok === true && nobody.window === undefined
  )
  await call('watch', { on: true })
  const other = some ? { hwnd: some.hwnd } : { hwnd: 0 }
  for (const [what, cmd, args] of [
    ['a click posted to a window outside the task’s apps', 'click-direct', { x: 200, y: 200 }],
    [
      'a drag posted to a window outside the task’s apps',
      'drag-direct',
      { x: 200, y: 200, x2: 300, y2: 300 }
    ],
    ['a key posted to a window outside the task’s apps', 'key-direct', { ...other, keys: 'enter' }],
    ['typing posted to a window outside the task’s apps', 'type-direct', { ...other, text: 'x' }],
    [
      'a scroll posted to a window outside the task’s apps',
      'scroll-direct',
      { x: 200, y: 200, dy: 1 }
    ],
    ['reading the control at a point outside the task’s apps', 'at', { x: 200, y: 200 }],
    [
      'a picture of a spot outside the task’s apps, behind or not',
      'crop',
      { x: 200, y: 200, size: 160 }
    ],
    ['working in a window outside the task’s apps', 'activate', { ...other, quiet: true }],
    ['naming the task’s window when it has none', 'task-window', {}],
    // Told the user said yes: still nothing to bring to the front, and nothing is pushed aside.
    ['taking the front when the task has no window', 'bring-back', { take: true }],
    ['the Windows key, posted', 'key-direct', { ...other, keys: 'win' }]
  ]) {
    const answer = await call(cmd, args)
    check(`${what} is refused`, refused(answer), answer.error)
  }
  // The task's own window (decisions §92.2): the user's windows of an app they are using
  // are kept apart from the task's. Nothing is opened here: only what must be refused.
  check('it says it keeps the user’s windows apart from the task’s', hello.own === 1)
  const using = await call('in-use', { own: [] })
  check(
    'it says which app windows the user is using',
    using.ok === true && Array.isArray(using.windows) && typeof using.watched === 'number',
    using.error
  )
  check(
    'a window in use is told by its program, never by what was typed',
    (using.windows ?? []).every(
      (w) => typeof w.path === 'string' && typeof w.front === 'boolean' && !('keys' in w)
    )
  )
  const shareOther = await call('own-window', { path: notepad, on: true })
  check('sharing an app that isn’t approved is refused', refused(shareOther), shareOther.error)
  const openOther = await call('open-own', { path: notepad, args: [] })
  check(
    'a window of its own in an app that isn’t approved is refused',
    refused(openOther),
    openOther.error
  )
  await call('policy', { apps: [{ path: notepad, level: 'full' }] })
  const unshared = await call('open-own', { path: notepad, args: [] })
  check(
    'a window of its own in an app that isn’t shared with the user is refused',
    refused(unshared),
    unshared.error
  )
  const shared = await call('own-window', { path: notepad, on: true })
  check('an approved app can be shared with the user', shared.ok === true, shared.error)
  const evil = await call('open-own', { path: notepad, args: ['/c calc.exe'] })
  check(
    'a program is never started with anything but a known way to ask for a new window',
    refused(evil),
    evil.error
  )
  check(
    'the user being done with an app is accepted',
    (await call('own-window', { path: notepad, on: false })).ok === true
  )
  await call('policy', { apps: [] })
  // A step that needs the user's mouse and keyboard waits for their answer: nothing is done meanwhile.
  check('it can wait for the user’s answer', (await call('need', { text: 'Checking' })).ok === true)
  check('nothing is done while it waits', (await call('status')).paused === true)
  await call('watch', { on: true })
  check('it goes on when the engine says so', (await call('status')).paused === false)
  await call('watch', { on: false })
  const back = await call('background', { on: false })
  check('it goes back to the whole screen', back.ok === true && back.on === false)
  await call('policy', { apps: [{ path: notepad, level: 'full' }] })
  const whole = await call('own-window', { path: notepad, on: true })
  check(
    'an app is shared with the user only while they keep working in other apps',
    refused(whole),
    whole.error
  )
  await call('policy', { apps: [] })
  // Recordings in a desktop app (decisions §89.9): only in an app the user allowed.
  const save = { name: 'Save', kind: 'Button' }
  for (const [what, cmd, args] of [
    ['recording in an app that isn’t approved', 'record', { on: true, path: notepad, text: 'x' }],
    ['recording in a terminal', 'record', { on: true, path: join(system, 'cmd.exe'), text: 'x' }],
    ['looking for a control outside the task’s apps', 'peek', { path: notepad, target: save }],
    ['pressing a control outside the task’s apps', 'press', { path: notepad, target: save }],
    ['filling a field outside the task’s apps', 'fill', { path: notepad, target: save, text: 'x' }]
  ]) {
    const answer = await call(cmd, args)
    check(`${what} is refused`, refused(answer), answer.error)
  }
  check('stopping a recording that never began is fine', (await call('record', { on: false })).ok)
  const notice = await call('notice', { text: 'Checking the notice', seconds: 0 })
  check('a notice nobody cancelled says so', notice.ok === true && notice.cancelled === false)
} catch (error) {
  check('the helper answers every command', false, error.message)
}
child.stdin.end()
if (child.exitCode === null) await new Promise((resolve) => child.on('exit', resolve))
check('it leaves when the engine closes its input', child.exitCode === 0)

// Inside the virtual machine (decisions §89.13) the helper is spoken to through a folder:
// the same program, started the same way, here on this computer. (Closing the virtual
// machine's Windows is never tried here.)
const exchange = mkdtempSync(join(tmpdir(), 'titan117-exchange-'))
mkdirSync(join(exchange, 'in'))
mkdirSync(join(exchange, 'out'))
const inside = spawn(exe, ['--exchange', exchange], { stdio: 'ignore', windowsHide: true })
let sent = 0
const ask = async (cmd, more = {}) => {
  const id = ++sent
  const name = String(id).padStart(8, '0')
  writeFileSync(join(exchange, 'in', `${name}.tmp`), JSON.stringify({ id, cmd, ...more }))
  renameSync(join(exchange, 'in', `${name}.tmp`), join(exchange, 'in', `${name}.json`))
  for (const until = Date.now() + 20_000; Date.now() < until;) {
    const files = readdirSync(join(exchange, 'out')).filter((n) => n.endsWith('.json'))
    for (const file of files.sort()) {
      const message = JSON.parse(readFileSync(join(exchange, 'out', file), 'utf8'))
      rmSync(join(exchange, 'out', file))
      if (message.id === id) return message
    }
    await new Promise((resolve) => setTimeout(resolve, 40))
  }
  throw new Error(`${cmd}: no answer through the folder in 20 seconds`)
}
try {
  const hello = await ask('hello')
  check('through a folder it starts and answers', hello.ok === true && hello.vm === true)
  const list = await ask('windows')
  check('through a folder it lists windows', list.ok === true && Array.isArray(list.windows))
  // Answers are files there, and a frame must never be one (decisions §90.5).
  const kept = await ask('frames', { on: true })
  check('through a folder no frames are kept', refused(kept), kept.error)
  // The virtual machine's desktop is nobody's to work on meanwhile (decisions §90.14).
  const beside = await ask('background', { on: true })
  check('through a folder the screen stays whole', refused(beside), beside.error)
  const click = await ask('click', { x: 200, y: 200 })
  check('through a folder a click outside the task’s apps is refused', refused(click), click.error)
  await ask('leave')
  if (inside.exitCode === null)
    await Promise.race([
      new Promise((resolve) => inside.on('exit', resolve)),
      new Promise((resolve) => setTimeout(resolve, 5000))
    ])
  check('it leaves when the engine says so', inside.exitCode === 0)
} catch (error) {
  check('the helper answers through a folder', false, error.message)
  inside.kill()
}
rmSync(exchange, { recursive: true, force: true })
if (failures.length) {
  console.error(`\n${failures.length} check(s) failed.`)
  process.exit(1)
}
console.log('\nThe computer-use helper passed its checks.')
