// Sound (decisions §84): settings read safely, and which engine events make a sound.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const store = new Map<string, string>()
let focused = false
const played: string[] = []

beforeEach(() => {
  vi.resetModules()
  store.clear()
  played.length = 0
  focused = false
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v)
  })
  vi.stubGlobal('document', { hasFocus: () => focused })
  // A stand-in audio context that records each tone's starting pitch.
  class FakeParam {
    value = 0
    setValueAtTime(v: number): void {
      played.push(`f${Math.round(v)}`)
    }
    // Ramps change nothing the tests look at.
    linearRampToValueAtTime(): void {
      return undefined
    }
    exponentialRampToValueAtTime(): void {
      return undefined
    }
  }
  const node = (): Record<string, unknown> => ({
    connect: (n: unknown) => n,
    start: (): void => undefined,
    stop: (): void => undefined,
    gain: new FakeParam(),
    frequency: new FakeParam(),
    Q: new FakeParam(),
    type: ''
  })
  vi.stubGlobal(
    'AudioContext',
    class {
      state = 'running'
      currentTime = 0
      sampleRate = 8000
      destination = {}
      createGain = node
      createOscillator = node
      createBiquadFilter = node
      createBufferSource = node
      createBuffer = (): { getChannelData: () => Float32Array } => ({
        getChannelData: () => new Float32Array(8)
      })
    }
  )
})

const task = (id: string, status: string): never =>
  ({ type: 'task', task: { id, status } }) as never
const approval = (id: string): never =>
  ({ type: 'approval', approval: { id, taskId: 't', status: 'pending' } }) as never

describe('sound settings', () => {
  const ALL = {
    sidebar: true,
    chat: true,
    panel: true,
    toolbar: true,
    settings: true,
    screens: true
  }

  it('starts with sound on actions and tasks, in every area (decisions §102.8)', async () => {
    const { readSoundSettings } = await import('../src/renderer/src/sound')
    expect(readSoundSettings()).toEqual({
      actions: true,
      areas: ALL,
      tasks: true,
      style: 'soft',
      volume: 0.7
    })
  })

  it('keeps what was chosen before areas existed, and ignores hand-edited nonsense', async () => {
    // Someone who had switched action sounds off keeps them off.
    store.set('titan117.sound', JSON.stringify({ actions: false, tasks: true }))
    const { readSoundSettings } = await import('../src/renderer/src/sound')
    expect(readSoundSettings().actions).toBe(false)
    expect(readSoundSettings().areas).toEqual(ALL)
    store.set(
      'titan117.sound',
      JSON.stringify({ actions: 'yes', style: 'loud', volume: 9, areas: { chat: false, panel: 0 } })
    )
    expect(readSoundSettings()).toEqual({
      actions: true,
      areas: { ...ALL, chat: false },
      tasks: true,
      style: 'soft',
      volume: 1
    })
    store.set('titan117.sound', '{not json')
    expect(readSoundSettings().areas).toEqual(ALL)
  })

  it('knows which area a button is in', async () => {
    const { soundAreaOf } = await import('../src/renderer/src/sound')
    const inside =
      (...found: string[]) =>
      (selector: string) =>
        found.some((f) => selector.split(', ').includes(f))
    expect(soundAreaOf(inside('.rail'))).toBe('sidebar')
    expect(soundAreaOf(inside('.side'))).toBe('sidebar')
    expect(soundAreaOf(inside('.composer'))).toBe('chat')
    expect(soundAreaOf(inside('.right'))).toBe('panel')
    expect(soundAreaOf(inside('.toolbar'))).toBe('toolbar')
    expect(soundAreaOf(inside('.settings-page'))).toBe('settings')
    // Settings' own list is in the sidebar; a dialog over everything is "other screens".
    expect(soundAreaOf(inside('.side', '.settings-page'))).toBe('sidebar')
    expect(soundAreaOf(inside())).toBe('screens')
  })

  it('an area switched off is quiet, the others still sound', async () => {
    const sound = await import('../src/renderer/src/sound')
    sound.actionSound('tap', 'chat')
    const once = played.length
    expect(once).toBeGreaterThan(0)
    sound.saveSoundSettings({
      ...sound.readSoundSettings(),
      areas: { ...sound.readSoundSettings().areas, chat: false }
    })
    sound.actionSound('tap', 'chat')
    expect(played.length).toBe(once)
    sound.actionSound('tap', 'sidebar')
    expect(played.length).toBeGreaterThan(once)
    // Everything off: no area sounds.
    sound.saveSoundSettings({ ...sound.readSoundSettings(), actions: false })
    const before = played.length
    sound.actionSound('tap', 'sidebar')
    expect(played.length).toBe(before)
  })
})

describe('task sounds', () => {
  it('plays done only for a task seen working, and only when the app is not in front', async () => {
    const { eventSound } = await import('../src/renderer/src/sound')
    eventSound(task('a', 'done')) // already done when first seen: quiet
    expect(played).toEqual([])
    eventSound(task('a', 'running'))
    focused = true
    eventSound(task('a', 'done')) // in front: quiet
    expect(played).toEqual([])
    focused = false
    eventSound(task('b', 'running'))
    eventSound(task('b', 'done'))
    expect(played.length).toBeGreaterThan(0)
  })

  it('plays needs you once per approval, and never with task sounds off', async () => {
    const sound = await import('../src/renderer/src/sound')
    sound.eventSound(approval('x'))
    const once = played.length
    expect(once).toBeGreaterThan(0)
    sound.eventSound(approval('x'))
    expect(played.length).toBe(once)
    sound.saveSoundSettings({ ...sound.readSoundSettings(), tasks: false })
    sound.eventSound(approval('y'))
    expect(played.length).toBe(once)
  })
})
