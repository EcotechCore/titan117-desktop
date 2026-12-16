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
  it('starts with actions off and task sounds on', async () => {
    const { readSoundSettings } = await import('../src/renderer/src/sound')
    expect(readSoundSettings()).toEqual({ actions: false, tasks: true, style: 'soft', volume: 0.7 })
  })

  it('ignores hand-edited nonsense', async () => {
    store.set('titan117.sound', JSON.stringify({ actions: 'yes', style: 'loud', volume: 9 }))
    const { readSoundSettings } = await import('../src/renderer/src/sound')
    expect(readSoundSettings()).toEqual({ actions: false, tasks: true, style: 'soft', volume: 1 })
    store.set('titan117.sound', '{not json')
    expect(readSoundSettings().actions).toBe(false)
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
