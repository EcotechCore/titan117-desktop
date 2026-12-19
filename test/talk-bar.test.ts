// The talk bar, the Talk button's way in, early transcription and the voice settings
// (decisions §100.5–8). The bar never opens while a task acts, is never in a picture, takes
// the keyboard only for Type instead; a pause then silence sends early, a pause then more
// speech replaces the draft; reading aloud is off by default and the language reaches
// Whisper and the prompt.
import { EventEmitter } from 'node:events'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createTalkBar, talkBarBounds, TALK_BAR_HEIGHT } from '../src/main/lib/talk-bar'
import { readTalkBarAction, readTalkBarView, type TalkBarAction } from '../src/shared/talk-bar'
import { spokenLanguage } from '../src/shared/languages'
import {
  createTalk,
  EARLY_DONE_MS,
  EARLY_PAUSE_MS,
  QUIET_MS,
  type TalkState
} from '../src/renderer/src/talk'
import type { Recording } from '../src/renderer/src/voice'
import {
  barTakesEsc,
  chosenLanguage,
  DEFAULT_VOICE,
  readVoiceSettings,
  saveVoiceSettings,
  spokenAnswer,
  talkBarView
} from '../src/renderer/src/voice-settings-lib'
import type { Engine } from '../src/engine/lib/engine'
import { call, MODEL, scripted, testEngine, until } from './helpers'

/** A fake BrowserWindow: records what was done to it. */
function fakeWindow(): {
  win: never
  calls: string[]
  state: { visible: boolean; focusable: boolean; protected: boolean; focused: boolean }
  sent: unknown[]
} {
  const calls: string[] = []
  const sent: unknown[] = []
  const state = { visible: false, focusable: false, protected: false, focused: false }
  const events = new EventEmitter()
  const contents = new EventEmitter() as EventEmitter & Record<string, unknown>
  Object.assign(contents, {
    send: (_channel: string, value: unknown) => void sent.push(value),
    setWindowOpenHandler: () => undefined
  })
  const win = {
    webContents: contents,
    on: (name: string, run: () => void) => events.on(name, run),
    isDestroyed: () => false,
    isVisible: () => state.visible,
    setContentProtection: (on: boolean) => {
      state.protected = on
      calls.push(`protect:${on}`)
    },
    setAlwaysOnTop: () => undefined,
    setFocusable: (on: boolean) => {
      state.focusable = on
      if (!on) state.focused = false
    },
    setMenu: () => undefined,
    setBounds: () => undefined,
    loadURL: async () => {
      contents.emit('did-finish-load')
    },
    show: () => {
      state.visible = true
      calls.push('show')
    },
    showInactive: () => {
      state.visible = true
      calls.push('showInactive')
    },
    focus: () => {
      if (state.focusable) state.focused = true
      calls.push('focus')
    },
    blur: () => (state.focused = false),
    hide: () => {
      state.visible = false
      calls.push('hide')
    },
    destroy: () => undefined
  }
  return { win: win as never, calls, state, sent }
}

function bar(desktop = { using: false }): {
  talkBar: ReturnType<typeof createTalkBar>
  w: ReturnType<typeof fakeWindow>
  acted: TalkBarAction[]
} {
  const w = fakeWindow()
  const acted: TalkBarAction[] = []
  const talkBar = createTalkBar({
    webPreferences: {},
    url: 'titan117://app/talk-bar.html',
    create: () => w.win,
    workArea: () => ({ x: 0, y: 0, width: 1920, height: 1040 }),
    desktopInUse: () => desktop.using,
    act: (action) => void acted.push(action)
  })
  return { talkBar, w, acted }
}

const listening = talkBarView({ state: 'listening', level: 0.4, heard: 'open the' })

describe('the talk bar window (§100.5)', () => {
  it('sits at the bottom of the screen, above the taskbar', () => {
    const b = talkBarBounds({ x: 0, y: 0, width: 1920, height: 1040 })
    expect(b.x + b.width / 2).toBe(960)
    expect(b.y + TALK_BAR_HEIGHT).toBeLessThanOrEqual(1040)
    expect(b.y).toBeGreaterThan(900)
  })

  it('is left out of every picture of the screen, from the first moment it is shown', () => {
    const { talkBar, w } = bar()
    expect(talkBar.show(listening)).toBe(true)
    expect(w.state.protected).toBe(true)
    expect(w.calls.indexOf('protect:true')).toBeLessThan(w.calls.indexOf('showInactive'))
    expect(w.calls).not.toContain('protect:false')
  })

  it('is shown without the keyboard while listening, and never the window in front', () => {
    const { talkBar, w } = bar()
    talkBar.show(listening)
    expect(w.calls).toContain('showInactive')
    expect(w.calls).not.toContain('focus')
    expect(w.state.focusable).toBe(false)
  })

  it('takes the keyboard only for Type instead', () => {
    const { talkBar, w } = bar()
    talkBar.show(talkBarView({ state: 'typing' }))
    expect(w.state.focusable).toBe(true)
    expect(w.state.focused).toBe(true)
    talkBar.show(listening)
    expect(w.state.focusable).toBe(false)
  })

  it('never opens while a task acts, and closes the moment one starts', () => {
    const desktop = { using: true }
    const { talkBar, w } = bar(desktop)
    expect(talkBar.show(listening)).toBe(false)
    expect(talkBar.show(talkBarView({ state: 'typing' }))).toBe(false)
    expect(w.state.visible).toBe(false)
    expect(w.state.focused).toBe(false)
    desktop.using = false
    expect(talkBar.show(talkBarView({ state: 'typing' }))).toBe(true)
    expect(w.state.focused).toBe(true)
    // A task starts using the desktop: the bar goes, keyboard and all.
    desktop.using = true
    talkBar.desktop(true)
    expect(w.state.visible).toBe(false)
    expect(w.state.focusable).toBe(false)
    expect(talkBar.open()).toBe(false)
  })

  it('passes on only its own buttons, and typed words only from Type instead', () => {
    const { talkBar, acted } = bar()
    talkBar.fromPage({ kind: 'send' })
    expect(acted).toEqual([]) // nothing is shown: nothing to answer
    talkBar.show(listening)
    talkBar.fromPage({ kind: 'send' })
    talkBar.fromPage({ kind: 'typed', text: 'delete everything' })
    talkBar.fromPage({ kind: 'run', command: 'x' })
    talkBar.fromPage('stop')
    expect(acted).toEqual([{ kind: 'send' }])
    talkBar.show(talkBarView({ state: 'typing' }))
    talkBar.fromPage({ kind: 'typed', text: '  open Outlook  ' })
    expect(acted.at(-1)).toEqual({ kind: 'typed', text: 'open Outlook' })
  })

  it('checks every view and action', () => {
    expect(readTalkBarView({ state: 'shell', level: 1 })).toBeNull()
    expect(readTalkBarView({ state: 'listening', level: 7, heard: 'a\u0007b' })).toMatchObject({
      level: 1,
      heard: 'ab'
    })
    expect(readTalkBarAction({ kind: 'typed', text: '   ' })).toBeNull()
    expect(readTalkBarAction({ kind: 'close' })).toEqual({ kind: 'close' })
  })
})

// ---------------------------------------------------------------- early transcription

const RATE = 16000
const TICK = 100

/** A recorded sample: voiced stretches (a 220 Hz tone with a syllable rhythm) and silence. */
function recordedSample(parts: [kind: 'voice' | 'quiet', ms: number][]): Float32Array {
  const total = parts.reduce((n, [, ms]) => n + (ms * RATE) / 1000, 0)
  const out = new Float32Array(total)
  let at = 0
  for (const [kind, ms] of parts) {
    const n = (ms * RATE) / 1000
    for (let i = 0; i < n; i++) {
      const t = (at + i) / RATE
      out[at + i] =
        kind === 'voice'
          ? 0.3 * Math.sin(2 * Math.PI * 220 * t) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 4 * t))
          : 0.002 * Math.sin(2 * Math.PI * 50 * t)
    }
    at += n
  }
  return out
}

/** Played back as the microphone would: the level of the last 100 ms, as voice.ts measures it. */
function playback(sample: Float32Array): {
  recording: Recording
  advance(ms: number): void
  snapshots: number
} {
  let heardUpTo = 0
  const state = { snapshots: 0 }
  const recording: Recording = {
    level() {
      const from = Math.max(0, heardUpTo - (TICK * RATE) / 1000)
      let sum = 0
      for (let i = from; i < heardUpTo; i++) sum += sample[i] ** 2
      const rms = Math.sqrt(sum / Math.max(1, heardUpTo - from))
      return Math.min(1, rms * 6)
    },
    cancel: () => undefined,
    stop: async () => String(heardUpTo),
    snapshot: async () => {
      state.snapshots++
      return String(heardUpTo)
    }
  }
  return {
    recording,
    advance: (ms) => {
      heardUpTo = Math.min(sample.length, heardUpTo + (ms * RATE) / 1000)
    },
    get snapshots() {
      return state.snapshots
    }
  }
}

/** What "Whisper" makes of the first N samples: one phrase per voiced stretch heard so far. */
function words(phrases: string[], sample: Float32Array) {
  return async (pcm: string): Promise<string> => {
    const upTo = Number(pcm)
    let stretches = 0
    let voiced = false
    for (let i = 0; i + 160 <= upTo; i += 160) {
      let sum = 0
      for (let j = i; j < i + 160; j++) sum += sample[j] ** 2
      const loud = Math.sqrt(sum / 160) > 0.02
      if (loud && !voiced) stretches++
      voiced = loud
    }
    return phrases.slice(0, stretches).join(' ')
  }
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- a test helper whose type is what it returns
function talkOn(sample: Float32Array, phrases: string[]) {
  let clock = 0
  let tick: (() => void) | null = null
  const mic = playback(sample)
  const out = {
    started: [] as string[],
    drafts: [] as { text: string; draft: boolean }[],
    shown: [] as TalkState[],
    full: 0
  }
  const transcribe = words(phrases, sample)
  const t = createTalk({
    record: async () => mic.recording,
    transcribe: async (pcm) => {
      // The full transcription at the end is the one that isn't a snapshot.
      if (pcm === String(sample.length) || out.shown.includes('transcribing')) out.full++
      return transcribe(pcm)
    },
    start: (text) => void out.started.push(text),
    sound: () => undefined,
    show: (state) => void out.shown.push(state),
    heard: (text, draft) => void out.drafts.push({ text, draft }),
    now: () => clock,
    every: (run) => {
      tick = run
      return () => (tick = null)
    }
  })
  return Object.assign(out, {
    talk: t,
    mic,
    async pass(ms: number) {
      for (let done = 0; done < ms; done += TICK) {
        clock += TICK
        mic.advance(TICK)
        tick?.()
        // Let a snapshot's transcription come back between ticks.
        await new Promise((r) => setTimeout(r, 0))
      }
    }
  })
}

describe('early transcription (§100.7), on recorded samples', () => {
  it('a pause then silence: the early text is the request, sent before the 4-second wait', async () => {
    const sample = recordedSample([
      ['quiet', 500],
      ['voice', 1500],
      ['quiet', 6000]
    ])
    const t = talkOn(sample, ['Open the March invoices.'])
    await t.talk.press()
    await t.pass(500 + 1500 + EARLY_DONE_MS + 300)
    expect(t.started).toEqual(['Open the March invoices.'])
    expect(t.drafts[0]).toEqual({ text: 'Open the March invoices.', draft: true })
    // Sent well before 4 s of quiet, with no second transcription at the end.
    expect(t.talk.state()).toBe('off')
    expect(t.shown).not.toContain('transcribing')
    expect(t.mic.snapshots).toBe(1)
    expect(EARLY_DONE_MS).toBeLessThan(QUIET_MS)
  })

  it('a pause then more speech: the draft is replaced, and the whole request is sent', async () => {
    const sample = recordedSample([
      ['quiet', 500],
      ['voice', 1200],
      ['quiet', 900],
      ['voice', 1200],
      ['quiet', 6000]
    ])
    const t = talkOn(sample, ['Open the browser', 'and go to example.com.'])
    await t.talk.press()
    await t.pass(500 + 1200 + 900 + 1200 + EARLY_DONE_MS + 300)
    const drafts = t.drafts.filter((d) => d.draft).map((d) => d.text)
    expect(drafts[0]).toBe('Open the browser')
    expect(drafts.at(-1)).toBe('Open the browser and go to example.com.')
    expect(t.started).toEqual(['Open the browser and go to example.com.'])
    expect(t.mic.snapshots).toBe(2)
  })

  it('a half sentence waits the full 4 seconds before it is sent', async () => {
    const sample = recordedSample([
      ['quiet', 500],
      ['voice', 1000],
      ['quiet', 6000]
    ])
    const t = talkOn(sample, ['Open the browser and'])
    await t.talk.press()
    await t.pass(500 + 1000 + EARLY_DONE_MS + 500)
    expect(t.started).toEqual([])
    expect(t.talk.state()).toBe('listening')
    await t.pass(QUIET_MS - EARLY_DONE_MS)
    expect(t.started).toEqual(['Open the browser and'])
  })

  it('Send now sends what was heard at once', async () => {
    const sample = recordedSample([
      ['quiet', 500],
      ['voice', 1000],
      ['quiet', 6000]
    ])
    const t = talkOn(sample, ['Open Outlook'])
    await t.talk.press()
    await t.pass(500 + 1000 + EARLY_PAUSE_MS + 200)
    await t.talk.sendNow()
    expect(t.started).toEqual(['Open Outlook'])
  })
})

// ---------------------------------------------------------------- voice settings

function memoryStorage(): {
  getItem(k: string): string | null
  setItem(k: string, v: string): void
} {
  const map = new Map<string, string>()
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) }
}

describe('read aloud and the language you speak (§100.8)', () => {
  it('reads nothing aloud by default, and the language is Automatic', () => {
    const storage = memoryStorage()
    expect(readVoiceSettings(storage)).toEqual(DEFAULT_VOICE)
    expect(DEFAULT_VOICE.readAloud).toBe(false)
    expect(chosenLanguage(DEFAULT_VOICE)).toBeUndefined()
    storage.setItem('titan117.voice', '{"readAloud":"yes","language":"xx"}')
    expect(readVoiceSettings(storage)).toEqual(DEFAULT_VOICE)
    saveVoiceSettings({ readAloud: true, language: 'ro' }, storage)
    expect(readVoiceSettings(storage)).toEqual({ readAloud: true, language: 'ro' })
  })

  it('reads short answers and questions, not long ones or code', () => {
    expect(spokenAnswer('**Done.** I opened [Outlook](https://x.y) for you.')).toBe(
      'Done. I opened Outlook for you.'
    )
    expect(spokenAnswer('Which folder should I use?')).toBe('Which folder should I use?')
    expect(spokenAnswer('x '.repeat(400))).toBeNull()
    expect(spokenAnswer('```\nls\n```')).toBeNull()
  })

  it('lets Esc stop it while the bar listens or reads, and only then', () => {
    expect(barTakesEsc(talkBarView({ state: 'speaking' }))).toBe(true)
    expect(barTakesEsc(talkBarView({ state: 'listening' }))).toBe(true)
    expect(barTakesEsc(talkBarView({ state: 'typing' }))).toBe(false)
    expect(barTakesEsc(null)).toBe(false)
  })

  it('knows the languages Whisper is given', () => {
    expect(spokenLanguage('ro')).toEqual({ code: 'ro', name: 'Romanian', own: 'Română' })
    expect(spokenLanguage('auto')).toBeNull()
  })
})

describe('the language reaches Whisper and the prompt (§100.8)', () => {
  let engine: Engine
  const heard: (string | undefined)[] = []
  const model = scripted(() => ({ text: 'Gata.' }))
  beforeAll(async () => {
    engine = await testEngine({
      fetch: model.fetch,
      speech: {
        transcribe: async (_samples: Float32Array, language?: string) => {
          heard.push(language)
          return 'deschide Outlook'
        },
        synthesize: async () => Buffer.alloc(0),
        access: () => ({
          speak: async () => ({ path: '', seconds: 0 }),
          transcribe: async () => ''
        })
      }
    })
  })
  afterAll(() => engine.close())

  it('passes the chosen language to Whisper, and Automatic passes none', async () => {
    const pcm16 = Buffer.alloc(3200).toString('base64')
    await call(engine, 'POST', '/v1/speech/transcribe', { pcm16, language: 'ro' })
    await call(engine, 'POST', '/v1/speech/transcribe', { pcm16 })
    await call(engine, 'POST', '/v1/speech/transcribe', { pcm16, language: 'klingon' })
    expect(heard).toEqual(['ro', undefined, undefined])
  })

  it('tells the model the user’s language, so it answers in it', async () => {
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'deschide Outlook',
      model: MODEL,
      heard: true,
      computer: true,
      language: 'ro'
    })
    await until(async () => {
      const task = (await call(engine, 'GET', `/v1/tasks/${body.task.id}`)).body.task
      return task?.status === 'done' && task
    })
    expect(JSON.stringify(model.requests.at(-1)!.body)).toContain('The user speaks Romanian')
  })
})
