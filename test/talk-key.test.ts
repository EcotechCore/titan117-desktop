// The talk key (decisions §92.7). Off until the user turns it on; the microphone
// opens only after the key; it stops on a second press or after 2 s of quiet; the
// heard text is on the plan card; a spoken "show me how…" starts Guide; the sound
// is never kept, only the text.
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  createTalkKey,
  DEFAULT_TALK_KEY,
  readTalkKey,
  writeTalkKey,
  type TalkKeySettings
} from '../src/main/lib/talk-key'
import {
  createTalk,
  heardText,
  HEARD_NOTHING,
  NO_MICROPHONE,
  NOTHING_MS,
  QUIET_MS,
  type TalkState
} from '../src/renderer/src/talk'
import type { Recording } from '../src/renderer/src/voice'
import { DEFAULT_TALK_SHORTCUT, isScreenShortcut } from '../src/shared/shortcut'
import { HEARD_LABEL } from '../src/engine/permissions'
import { fakeComputer, someWindows } from './fakes'
import { call, MODEL, scripted, tempFolder, testEngine, until, type TestEngine } from './helpers'

describe('the key itself (main process)', () => {
  function keys(saved?: TalkKeySettings): {
    key: ReturnType<typeof createTalkKey>
    held: Map<string, () => void>
    presses: number[]
    written: TalkKeySettings[]
    taken: Set<string>
  } {
    const held = new Map<string, () => void>()
    const presses: number[] = []
    const written: TalkKeySettings[] = []
    const taken = new Set<string>()
    let now = saved ?? { ...DEFAULT_TALK_KEY }
    const key = createTalkKey({
      read: () => now,
      write: (next) => {
        now = next
        written.push(next)
      },
      shortcuts: {
        register: (accelerator, pressed) => {
          if (taken.has(accelerator)) return false
          held.set(accelerator, pressed)
          return true
        },
        unregister: (accelerator) => void held.delete(accelerator)
      },
      pressed: () => void presses.push(1),
      microphone: () => 'granted'
    })
    return { key, held, presses, written, taken }
  }

  it('is off by default, with Ctrl+Alt+Space as its keys, and registers nothing', () => {
    expect(DEFAULT_TALK_KEY).toEqual({ on: false, shortcut: 'Control+Alt+Space' })
    expect(isScreenShortcut(DEFAULT_TALK_SHORTCUT)).toBe(true)
    const t = keys()
    expect(t.key.view()).toMatchObject({ on: false, registered: false })
    expect(t.held.size).toBe(0)
  })

  it('reads a missing or damaged file as off', () => {
    const dir = mkdtempSync(join(tmpdir(), 'talk-'))
    expect(readTalkKey(dir)).toEqual(DEFAULT_TALK_KEY)
    writeFileSync(join(dir, 'talk-key.json'), '{"on":"yes","shortcut":"A"}')
    expect(readTalkKey(dir)).toEqual(DEFAULT_TALK_KEY)
    writeFileSync(join(dir, 'talk-key.json'), 'not json')
    expect(readTalkKey(dir)).toEqual(DEFAULT_TALK_KEY)
    writeTalkKey(dir, { on: true, shortcut: 'Control+Alt+T' })
    expect(readTalkKey(dir)).toEqual({ on: true, shortcut: 'Control+Alt+T' })
  })

  it('registers the keys only once turned on, and lets them go when turned off', () => {
    const t = keys()
    expect(t.key.set({ on: true })).toMatchObject({ on: true, registered: true })
    expect([...t.held.keys()]).toEqual(['Control+Alt+Space'])
    t.held.get('Control+Alt+Space')!()
    expect(t.presses).toHaveLength(1)
    expect(t.key.set({ on: false })).toMatchObject({ on: false, registered: false })
    expect(t.held.size).toBe(0)
    expect(t.written).toEqual([
      { on: true, shortcut: 'Control+Alt+Space' },
      { on: false, shortcut: 'Control+Alt+Space' }
    ])
  })

  it('changes its keys, refuses ones that are no shortcut, and says when another app holds them', () => {
    const t = keys({ on: true, shortcut: 'Control+Alt+Space' })
    expect(t.key.set({ shortcut: 'Control+Alt+T' })).toMatchObject({ registered: true })
    expect([...t.held.keys()]).toEqual(['Control+Alt+T'])
    const bad = t.key.set({ shortcut: 'Space' })
    expect(bad.error).toBeTruthy()
    expect(bad.shortcut).toBe('Control+Alt+T')
    t.taken.add('Control+Alt+M')
    expect(t.key.set({ shortcut: 'Control+Alt+M' })).toMatchObject({ on: true, registered: false })
    expect(t.held.size).toBe(0)
    t.key.stop()
  })
})

describe('listening (the window)', () => {
  function talk(options: { text?: string; noMicrophone?: boolean } = {}): {
    press(): Promise<void>
    pass(ms: number, level?: number): Promise<void>
    opened: number
    stopped: number
    cancelled: number
    started: string[]
    sounds: string[]
    shown: { state: TalkState; note?: string }[]
    state(): TalkState
  } {
    let clock = 1000
    let level = 0
    let tick: (() => void) | null = null
    const out = {
      opened: 0,
      stopped: 0,
      cancelled: 0,
      started: [] as string[],
      sounds: [] as string[],
      shown: [] as { state: TalkState; note?: string }[]
    }
    const recording: Recording = {
      level: () => level,
      cancel: () => void out.cancelled++,
      stop: async () => {
        out.stopped++
        return 'cGNt'
      }
    }
    const t = createTalk({
      record: async () => {
        if (options.noMicrophone) throw new Error('NotAllowedError')
        out.opened++
        return recording
      },
      transcribe: async () => options.text ?? 'open the March note',
      start: (text) => void out.started.push(text),
      sound: (name) => void out.sounds.push(name),
      show: (state, note) => void out.shown.push({ state, ...(note ? { note } : {}) }),
      now: () => clock,
      every: (run) => {
        tick = run
        return () => {
          tick = null
        }
      }
    })
    return Object.assign(out, {
      press: () => t.press(),
      state: () => t.state(),
      async pass(ms: number, at = 0) {
        level = at
        for (let done = 0; done < ms; done += 100) {
          clock += 100
          tick?.()
          await Promise.resolve()
        }
        await new Promise((r) => setTimeout(r, 0))
      }
    })
  }

  it('opens the microphone only after the key', async () => {
    const t = talk()
    expect(t.opened).toBe(0)
    expect(t.state()).toBe('off')
    await t.pass(5000, 0.9)
    expect(t.opened).toBe(0)
    await t.press()
    expect(t.opened).toBe(1)
    expect(t.state()).toBe('listening')
    expect(t.sounds).toEqual(['listen'])
  })

  it('stops after 2 seconds of quiet and starts a task with the words', async () => {
    const t = talk()
    await t.press()
    await t.pass(1500, 0.5)
    await t.pass(QUIET_MS - 200)
    expect(t.state()).toBe('listening')
    await t.pass(300)
    expect(t.state()).toBe('off')
    expect(t.started).toEqual(['open the March note'])
    expect(t.sounds).toEqual(['listen', 'heard'])
    expect(t.shown.map((s) => s.state)).toEqual(['listening', 'transcribing', 'off'])
  })

  it('stops when the key is pressed again', async () => {
    const t = talk()
    await t.press()
    await t.pass(1000, 0.5)
    await t.press()
    expect(t.state()).toBe('off')
    expect(t.stopped).toBe(1)
    expect(t.started).toEqual(['open the March note'])
  })

  it('starts nothing when nothing was said', async () => {
    const quiet = talk()
    await quiet.press()
    await quiet.pass(NOTHING_MS + 100)
    expect(quiet.state()).toBe('off')
    expect(quiet.started).toEqual([])
    expect(quiet.cancelled).toBe(1)
    expect(quiet.stopped).toBe(0)
    expect(quiet.shown.at(-1)).toEqual({ state: 'off', note: HEARD_NOTHING })
    // Sound that Whisper has no words for starts nothing either.
    const noise = talk({ text: ' [BLANK_AUDIO] ' })
    await noise.press()
    await noise.pass(1000, 0.5)
    await noise.press()
    expect(noise.started).toEqual([])
    expect(noise.shown.at(-1)).toEqual({ state: 'off', note: HEARD_NOTHING })
  })

  it('says so when Windows keeps the microphone from it', async () => {
    const t = talk({ noMicrophone: true })
    await t.press()
    expect(t.state()).toBe('off')
    expect(t.shown.at(-1)).toEqual({ state: 'off', note: NO_MICROPHONE })
    expect(t.started).toEqual([])
  })

  it('knows words from no words', () => {
    expect(heardText('  Show me how to  save this. ')).toBe('Show me how to save this.')
    expect(heardText('[BLANK_AUDIO]')).toBe('')
    expect(heardText('(silence) [Music]')).toBe('')
    expect(heardText('...')).toBe('')
  })
})

describe('what was heard, in the engine', () => {
  let engine: TestEngine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  const plan = { name: 'computer_plan', input: { plan: 'Open the note', apps: ['Notes'] } }

  async function planCard(body: Record<string, unknown>): Promise<{
    taskId: string
    summary: string
    folder: string
  }> {
    const computer = fakeComputer(someWindows())
    computer.background = true
    const folder = tempFolder()
    engine = await testEngine({
      fetch: scripted([{ toolCalls: [plan] }]).fetch,
      folder,
      computer: computer.host
    })
    const { body: made } = await call(engine, 'POST', '/v1/tasks', { model: MODEL, ...body })
    const taskId = made.task.id as string
    let summary = ''
    await until(async () => {
      const card = engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0]
      summary = card?.summary ?? ''
      return !!card
    }, 20_000)
    return { taskId, summary, folder }
  }

  it('shows the heard words on the plan card and keeps only the text', async () => {
    const t = await planCard({ text: 'Open the March note', heard: true })
    expect(t.summary.startsWith(`${HEARD_LABEL} “Open the March note”\n`)).toBe(true)
    const log = (await call(engine!, 'GET', `/v1/tasks/${t.taskId}`)).body.activity as {
      summary: string
      tool: string | null
    }[]
    expect(log.find((a) => a.tool === 'talk_key')?.summary).toContain('Open the March note')
    // No sound file anywhere in the task's folder.
    expect(readdirSync(t.folder).filter((f) => /\.(wav|webm|ogg|mp3|pcm)$/i.test(f))).toEqual([])
  })

  it('says nothing of the kind on a typed task', async () => {
    const t = await planCard({ text: 'Open the March note' })
    expect(t.summary).not.toContain(HEARD_LABEL)
  })

  it('takes no "heard" from a paired device', async () => {
    const t = await planCard({ text: 'Open the March note', heard: true, startedFrom: 'device' })
    expect(t.summary).not.toContain(HEARD_LABEL)
  })

  it('starts Guide for a spoken "show me how…"', async () => {
    const computer = fakeComputer(someWindows())
    engine = await testEngine({
      fetch: scripted([{ text: 'Click Save.' }]).fetch,
      folder: tempFolder(),
      computer: computer.host
    })
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'Show me how to save this note',
      model: MODEL,
      heard: true
    })
    expect(body.task.mode).toBe('guide')
    await until(async () => !engine!.parts.runtime.isRunning(body.task.id), 20_000)
    expect(computer.actions).toEqual([])
  })

  it('shows Titan listening on the screen while the window records', async () => {
    const computer = fakeComputer(someWindows())
    engine = await testEngine({
      fetch: scripted([]).fetch,
      folder: tempFolder(),
      computer: computer.host
    })
    await call(engine, 'POST', '/v1/computer-talk', { listening: true })
    expect(computer.scenes.at(-1)?.companion).toEqual({ state: 'listening' })
    await call(engine, 'POST', '/v1/computer-talk', { listening: false })
    expect(computer.scenes.at(-1)?.companion ?? null).toBeNull()
  })
})
