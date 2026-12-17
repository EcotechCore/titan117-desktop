// Computer use in a virtual machine (feature 8.7; decisions §89.13): the
// Windows Sandbox file, the folder our helper inside it is spoken to through,
// and the rules inside it: no plan card, only final steps ask, one at a time.
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { PermissionError } from '../src/engine/lib/folders'
import {
  createComputerVm,
  createExchangeHelper,
  SANDBOX_OFF,
  vmConfig,
  vmFolders,
  withVm,
  type ComputerVm
} from '../src/engine/lib/computer/vm'
import { fakeComputer, someWindows, type FakeComputer } from './fakes'
import { call, MODEL, scripted, tempFolder, testEngine, until, type TestEngine } from './helpers'

const refused = async (work: Promise<unknown>): Promise<string> => {
  try {
    await work
  } catch (error) {
    return (error as Error).message
  }
  return ''
}

describe('the Windows Sandbox file (decisions §89.13)', () => {
  const config = (network = false): string =>
    vmConfig({
      helperDir: 'C:\\Program Files\\Titan117\\resources\\helper',
      helper: 'titan-computer.exe',
      exchangeDir: 'C:\\Users\\me\\AppData\\Titan117\\scratch\\computer-vm\\exchange-1',
      folders: vmFolders(['C:\\Users\\me\\Documents\\Books & Co']),
      network
    })

  it('keeps the network, the clipboard, the microphone, the camera, printers and the virtual GPU off', () => {
    const wsb = config()
    for (const off of [
      '<Networking>Disable</Networking>',
      '<VGpu>Disable</VGpu>',
      '<ClipboardRedirection>Disable</ClipboardRedirection>',
      '<PrinterRedirection>Disable</PrinterRedirection>',
      '<AudioInput>Disable</AudioInput>',
      '<VideoInput>Disable</VideoInput>',
      '<ProtectedClient>Enable</ProtectedClient>'
    ])
      expect(wsb).toContain(off)
    // The network is on only when the user switched it on for the task.
    expect(config(true)).toContain('<Networking>Enable</Networking>')
  })

  it('maps our helper and the user’s folders read-only; only the exchange folder can be written', () => {
    const wsb = config()
    const folders = [...wsb.matchAll(/<MappedFolder>([\s\S]*?)<\/MappedFolder>/g)].map((m) => ({
      host: /<HostFolder>(.*)<\/HostFolder>/.exec(m[1])![1],
      inside: /<SandboxFolder>(.*)<\/SandboxFolder>/.exec(m[1])![1],
      readOnly: /<ReadOnly>(.*)<\/ReadOnly>/.exec(m[1])![1]
    }))
    expect(folders).toEqual([
      {
        host: 'C:\\Program Files\\Titan117\\resources\\helper',
        inside: 'C:\\Titan117\\helper',
        readOnly: 'true'
      },
      {
        host: 'C:\\Users\\me\\AppData\\Titan117\\scratch\\computer-vm\\exchange-1',
        inside: 'C:\\Titan117\\exchange',
        readOnly: 'false'
      },
      {
        // A name can't break out of the file.
        host: 'C:\\Users\\me\\Documents\\Books &amp; Co',
        inside: 'C:\\Users\\WDAGUtilityAccount\\Desktop\\Books  Co',
        readOnly: 'true'
      }
    ])
    expect(wsb).toContain(
      '<Command>&quot;C:\\Titan117\\helper\\titan-computer.exe&quot; --exchange &quot;C:\\Titan117\\exchange&quot;</Command>'
    )
  })

  it('gives each shared folder a plain name of its own', () => {
    expect(
      vmFolders(['C:\\a\\Reports', 'D:\\b\\reports', 'C:\\c\\<x>"y"', 'C:\\']).map((f) => f.name)
    ).toEqual(['Reports', 'reports 2', 'xy', 'Folder'])
  })
})

describe('speaking to the helper through a folder', () => {
  const dirs: string[] = []
  const timers: NodeJS.Timeout[] = []
  afterEach(() => {
    timers.splice(0).forEach(clearInterval)
    dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true }))
  })

  /** The other side, as our helper does it: commands in order, answers written whole. */
  function otherSide(answer: (command: Record<string, unknown>) => Record<string, unknown>): {
    dir: string
    say(message: unknown, name?: string): void
  } {
    const dir = tempFolder()
    dirs.push(dir)
    mkdirSync(join(dir, 'in'), { recursive: true })
    mkdirSync(join(dir, 'out'), { recursive: true })
    let written = 0
    const say = (message: unknown, name?: string): void => {
      const file = name ?? `${String(++written).padStart(8, '0')}.json`
      writeFileSync(
        join(dir, 'out', `${file}.tmp`),
        typeof message === 'string' ? message : JSON.stringify(message)
      )
      renameSync(join(dir, 'out', `${file}.tmp`), join(dir, 'out', file))
    }
    timers.push(
      setInterval(() => {
        if (!existsSync(join(dir, 'in'))) return
        for (const name of readdirSync(join(dir, 'in'))
          .filter((n) => n.endsWith('.json'))
          .sort()) {
          const command = JSON.parse(readFileSync(join(dir, 'in', name), 'utf8'))
          rmSync(join(dir, 'in', name))
          say({ id: command.id, ...answer(command) })
        }
      }, 10)
    )
    return { dir, say }
  }

  it('sends each command as a file and takes its answer, a refusal as a refusal', async () => {
    const side = otherSide((c) =>
      c['cmd'] === 'click'
        ? { ok: false, refused: true, error: 'That app isn’t approved.' }
        : c['cmd'] === 'boom'
          ? { ok: false, error: 'It broke.' }
          : { ok: true, echo: c['text'] }
    )
    const helper = createExchangeHelper(side.dir, { pollMs: 10 })
    expect(await helper.call('type', { text: 'héllo' })).toMatchObject({ ok: true, echo: 'héllo' })
    const no = await helper.call('click', { x: 1, y: 2 }).catch((e: unknown) => e)
    expect(no).toBeInstanceOf(PermissionError)
    expect(await refused(helper.call('boom'))).toBe('It broke.')
    helper.close()
  })

  it('passes on events, and reads nothing but numbered JSON files', async () => {
    const side = otherSide(() => ({ ok: true }))
    const helper = createExchangeHelper(side.dir, { pollMs: 10 })
    const events: string[] = []
    helper.onEvent((e) => events.push(e.event))
    side.say({ event: 'took-over', why: 'mouse' })
    // What a program inside the virtual machine might leave there.
    side.say('not json at all')
    side.say([1, 2, 3])
    side.say({ id: 1, ok: true, stolen: true }, 'answer.json')
    side.say({ id: 1, ok: true, stolen: true }, '..\\00000001.json')
    mkdirSync(join(side.dir, 'out', '00000099.json'))
    const answer = await helper.call<Record<string, unknown>>('hello')
    expect(answer['stolen']).toBeUndefined()
    await until(() => events.length > 0 || undefined)
    expect(events).toEqual(['took-over'])
    helper.close()
  })

  it('says so when the virtual machine doesn’t answer, and when it is closed', async () => {
    const dir = tempFolder()
    dirs.push(dir)
    const helper = createExchangeHelper(dir, { pollMs: 10, timeoutMs: 60 })
    expect(await refused(helper.call('hello'))).toMatch(/didn’t answer/)
    const other = createExchangeHelper(dir, { pollMs: 10 })
    const pending = refused(other.call('hello'))
    await new Promise((r) => setTimeout(r, 50))
    other.close()
    expect(await pending).toMatch(/is closed/)
    expect(await refused(other.call('hello'))).toMatch(/is closed/)
    helper.close()
  })
})

describe('inside the virtual machine (decisions §89.3, §89.13)', () => {
  const dirs: string[] = []
  afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })))

  function setUp(): {
    desktop: FakeComputer
    inside: FakeComputer
    vm: ComputerVm
    launched: string[]
    workDir: string
  } {
    const desktop = fakeComputer(someWindows())
    const inside = fakeComputer(someWindows())
    const workDir = join(tempFolder(), 'computer-vm')
    dirs.push(workDir)
    const launched: string[] = []
    const vm = createComputerVm({
      helperPath: () => 'C:\\Program Files\\Titan117\\resources\\helper\\titan-computer.exe',
      settings: () => inside.settings,
      workDir,
      launch: (_program, wsb) => void launched.push(readFileSync(wsb, 'utf8')),
      connect: () => inside.helper
    })
    return { desktop, inside, vm, launched, workDir }
  }

  it('opens with the network off, and then needs no plan card and no card for a new app', async () => {
    const { desktop, inside, vm, launched } = setUp()
    const cards: string[] = []
    const access = withVm(desktop.host, vm).forTask('t1', async (summary) => {
      cards.push(summary)
      return true
    })
    // On the desktop nothing works before the plan.
    expect(await refused(access.click({ x: 50, y: 20 }))).toMatch(/computer_plan/)
    const state = await access.vmStart({ folders: ['C:\\Users\\me\\Reports'], network: false })
    expect(state).toMatchObject({ network: false, folders: [{ name: 'Reports' }] })
    expect(launched).toHaveLength(1)
    expect(launched[0]).toContain('<Networking>Disable</Networking>')
    expect(launched[0]).toContain('C:\\Users\\WDAGUtilityAccount\\Desktop\\Reports')
    // A click in an app nobody named, and one on a control without a name: no card.
    await access.click({ x: 25, y: 10 })
    await access.click({ x: 125, y: 10 })
    expect(cards).toEqual([])
    expect(inside.actions).toEqual(['click 50,20', 'click 250,20'])
    // Nothing of it happened on the user's own desktop.
    expect(desktop.actions).toEqual([])
    expect(desktop.commands).not.toContain('hide')
    // Nothing is hidden inside it either: there is nothing of the user's to hide.
    expect(inside.commands).not.toContain('hide')
  })

  it('still asks before a final step, and still never uses a terminal', async () => {
    const { desktop, inside, vm } = setUp()
    const cards: string[] = []
    const access = withVm(desktop.host, vm).forTask('t1', async (summary) => {
      cards.push(summary)
      return false
    })
    await access.vmStart({ folders: [], network: false })
    expect(await refused(access.click({ x: 75, y: 10 }))).toMatch(/didn't approve "Delete note"/)
    expect(cards).toHaveLength(1)
    expect(cards[0]).toMatch(/final step/)
    const terminal = inside.windows.find((w) => /cmd|powershell|terminal/i.test(w.path))!
    const [x, y] = [(terminal.rect[0] + 10) / 2, (terminal.rect[1] + 10) / 2]
    expect(await refused(access.click({ x, y }))).toMatch(/never used by Titan117/)
    expect(inside.actions).toEqual([])
  })

  it('is one at a time, and closing it wipes it and gives the desktop back', async () => {
    const { desktop, inside, vm, workDir } = setUp()
    const host = withVm(desktop.host, vm)
    const first = host.forTask('t1', async () => true)
    const second = host.forTask('t2', async () => true)
    await first.vmStart({ folders: [], network: true })
    expect(vm.state()).toMatchObject({ taskId: 't1', network: true })
    expect(await refused(second.vmStart({ folders: [], network: false }))).toMatch(
      /Another task has the virtual machine open/
    )
    expect(await refused(first.vmStart({ folders: [], network: false }))).toMatch(/already open/)
    // The other task is still on the desktop, with its own rules.
    expect(await refused(second.click({ x: 50, y: 20 }))).toMatch(/computer_plan/)
    expect(await second.vmStop()).toBe(false)
    expect(await first.vmStop()).toBe(true)
    expect(inside.actions).toContain('shutdown')
    expect(vm.state()).toBeNull()
    expect(readdirSync(workDir).filter((n) => n.startsWith('exchange-'))).toEqual([])
    expect(await refused(first.click({ x: 50, y: 20 }))).toMatch(/computer_plan/)
    // A task that ends closes its virtual machine.
    await second.vmStart({ folders: [], network: false })
    await host.release('t2')
    expect(vm.state()).toBeNull()
  })

  it('says how to switch Windows Sandbox on where it is off', async () => {
    const vm = createComputerVm({
      helperPath: () => process.execPath,
      settings: () => ({ raised: [], never: [], taskLimitUsd: 1 }),
      workDir: join(tempFolder(), 'computer-vm'),
      program: join(tempFolder(), 'WindowsSandbox.exe')
    })
    const message = await refused(vm.start('t1', { folders: [], network: false }))
    expect(message).toBe(
      process.platform === 'win32'
        ? SANDBOX_OFF
        : 'The virtual machine works on Windows only for now. Tell the user; do not try again.'
    )
    expect(vm.state()).toBeNull()
  })

  it('gives up when the fresh Windows never answers', async () => {
    const { inside } = setUp()
    const workDir = join(tempFolder(), 'computer-vm')
    dirs.push(workDir)
    const vm = createComputerVm({
      helperPath: () => 'C:\\helper\\titan-computer.exe',
      settings: () => inside.settings,
      workDir,
      launch: () => undefined,
      connect: () => ({
        call: () => Promise.reject(new Error('The virtual machine didn’t answer.')),
        onEvent: () => undefined,
        close: () => undefined
      })
    })
    expect(await refused(vm.start('t1', { folders: [], network: false }))).toMatch(
      /didn’t start in time/
    )
    expect(vm.state()).toBeNull()
    // And another try is possible.
    expect(await refused(vm.start('t1', { folders: [], network: false }))).toMatch(
      /didn’t start in time/
    )
  })
})

describe('the virtual machine in a task (decisions §89.13)', () => {
  let engine: TestEngine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  type Turns = Extract<Parameters<typeof scripted>[0], unknown[]>
  async function setUp(turnsFor: (folder: string) => Turns): Promise<{
    inside: FakeComputer
    desktop: FakeComputer
    launched: string[]
    folder: string
  }> {
    const desktop = fakeComputer(someWindows())
    const inside = fakeComputer(someWindows())
    const launched: string[] = []
    const folder = tempFolder()
    mkdirSync(join(folder, 'reports'))
    engine = await testEngine({
      fetch: scripted(turnsFor(folder)).fetch,
      folder,
      computer: desktop.host,
      computerVm: createComputerVm({
        helperPath: () => 'C:\\helper\\titan-computer.exe',
        settings: () => inside.settings,
        workDir: join(tempFolder(), 'computer-vm'),
        launch: (_program, wsb) => void launched.push(readFileSync(wsb, 'utf8')),
        connect: () => inside.helper
      })
    })
    return { inside, desktop, launched, folder }
  }
  const pendingOf = (taskId: string) => () =>
    engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0]
  const toolOutputs = (taskId: string): string[] =>
    engine!.parts.store
      .listMessages(taskId)
      .flatMap(({ message }) => (message.role === 'tool' ? [message.output] : []))

  it('asks on the laptop before it opens, saying what it sees and that its network is on', async () => {
    const { inside, launched } = await setUp((folder) => [
      {
        toolCalls: [
          {
            name: 'computer_vm_start',
            input: { folders: [join(folder, 'reports')], network: true }
          }
        ]
      },
      { toolCalls: [{ name: 'computer_click', input: { x: 25, y: 10 } }] },
      { toolCalls: [{ name: 'computer_vm_stop', input: {} }] },
      { text: 'Done.' }
    ])
    const { body } = await call(engine!, 'POST', '/v1/tasks', { text: 'Try it out', model: MODEL })
    const taskId = body.task.id as string
    const card = await until(pendingOf(taskId), 10_000)
    expect(card.summary).toMatch(/virtual machine/)
    expect(card.summary).toMatch(/can look at, but not change: .*reports/)
    expect(card.summary).toMatch(/network is ON.*does not pass Titan117’s site checks/)
    expect(card.canAlways).toBe(false)
    const remote = (await call(engine!, 'GET', '/v1/remote')).body.approvals.find(
      (a: { id: string }) => a.id === card.id
    )
    expect(remote).toMatchObject({ laptopOnly: true })
    expect(launched).toEqual([])
    await call(engine!, 'POST', `/v1/approvals/${card.id}`, { answer: 'approve' })
    await engine!.parts.runtime.settled(taskId)
    expect(launched).toHaveLength(1)
    expect(launched[0]).toContain('<Networking>Enable</Networking>')
    // The click ran inside it without a plan card, and it was closed at the end.
    expect(inside.actions).toEqual(['click 50,20', 'shutdown'])
    expect(toolOutputs(taskId).join('\n')).toMatch(/The virtual machine is closed and wiped/)
    expect(engine!.parts.store.listApprovals({ taskId })).toHaveLength(1)
  })

  it('opens nothing when the user says no, and shows only folders the user allowed', async () => {
    const outside = tempFolder()
    const { launched } = await setUp(() => [
      { toolCalls: [{ name: 'computer_vm_start', input: {} }] },
      { toolCalls: [{ name: 'computer_vm_start', input: { folders: [outside] } }] },
      { text: 'Stopped.' }
    ])
    const { body } = await call(engine!, 'POST', '/v1/tasks', { text: 'Try it out', model: MODEL })
    const taskId = body.task.id as string
    const first = await until(pendingOf(taskId), 10_000)
    expect(first.summary).toMatch(/sees none of your files.*network is off/)
    await call(engine!, 'POST', `/v1/approvals/${first.id}`, { answer: 'deny' })
    const second = await until(
      () => (pendingOf(taskId)()?.id !== first.id ? pendingOf(taskId)() : undefined),
      10_000
    )
    await call(engine!, 'POST', `/v1/approvals/${second.id}`, { answer: 'approve' })
    await engine!.parts.runtime.settled(taskId)
    expect(launched).toEqual([])
    expect(toolOutputs(taskId)[1]).toMatch(/isn’t in a folder|not.*allowed|outside/i)
  })

  it('closes the virtual machine when the task ends without closing it', async () => {
    const { inside } = await setUp(() => [
      { toolCalls: [{ name: 'computer_vm_start', input: {} }] },
      { text: 'Done.' }
    ])
    const { body } = await call(engine!, 'POST', '/v1/tasks', { text: 'Try it out', model: MODEL })
    const taskId = body.task.id as string
    const card = await until(pendingOf(taskId), 10_000)
    await call(engine!, 'POST', `/v1/approvals/${card.id}`, { answer: 'approve' })
    await engine!.parts.runtime.settled(taskId)
    await until(() => inside.actions.includes('shutdown') || undefined, 10_000)
  })

  it('never opens for a task started from a chat', async () => {
    const { launched } = await setUp(() => [
      { toolCalls: [{ name: 'computer_vm_start', input: {} }] },
      { text: 'Stopped.' }
    ])
    const { body } = await call(engine!, 'POST', '/v1/tasks', {
      text: 'Try it out',
      model: MODEL,
      startedFrom: 'chat'
    })
    const taskId = body.task.id as string
    await engine!.parts.runtime.settled(taskId)
    expect(launched).toEqual([])
    expect(toolOutputs(taskId)[0]).toMatch(/can’t be used in a task started from a chat/)
  })
})
