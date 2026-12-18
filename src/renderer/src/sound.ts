/**
 * Sound, made in code (decisions §84, design.md §8). Each sound is a short sine or
 * triangle tone, or a burst of filtered noise, built with Web Audio: no audio files,
 * nothing to licence or download. Pitch and loudness vary a little so repeats don't
 * sound identical. The recipes are our own (OpenBot's code is ideas only, decisions §4).
 *
 * - Sound on actions: off by default. A tap for a button, a toggle for a switch, send.
 * - Done and needs you: on by default, and only when Titan117 isn't the window in front.
 * - Never on hover, on each key you type, or in a loop. One audio context, started on
 *   the first sound, never before; with every sound off none is ever made.
 *
 * The settings are this laptop's look and feel, not data: they live in the window's
 * localStorage, read defensively because it can be edited by hand.
 */
import type { EngineEvent, TaskStatus } from '../../shared/protocol'

export type SoundName =
  | 'tap'
  | 'toggle'
  | 'open'
  | 'close'
  | 'send'
  | 'success'
  | 'error'
  | 'done'
  | 'needs'
  /** The talk key (decisions §92.7): Titan started listening, and Titan heard you. */
  | 'listen'
  | 'heard'

export interface SoundSettings {
  /** Sound on actions (tap, toggle, send…). */
  actions: boolean
  /** Sound when a task finishes or needs you, only when the app isn't in front. */
  tasks: boolean
  style: 'soft' | 'click'
  /** 0–1. */
  volume: number
}

export const SOUND_DEFAULTS: SoundSettings = {
  actions: false,
  tasks: true,
  style: 'soft',
  volume: 0.7
}

const KEY = 'titan117.sound'

export function readSoundSettings(): SoundSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<SoundSettings>
    return {
      actions: typeof raw.actions === 'boolean' ? raw.actions : SOUND_DEFAULTS.actions,
      tasks: typeof raw.tasks === 'boolean' ? raw.tasks : SOUND_DEFAULTS.tasks,
      style: raw.style === 'click' ? 'click' : 'soft',
      volume:
        typeof raw.volume === 'number' && Number.isFinite(raw.volume)
          ? Math.min(1, Math.max(0, raw.volume))
          : SOUND_DEFAULTS.volume
    }
  } catch {
    return { ...SOUND_DEFAULTS }
  }
}

let settings: SoundSettings = readSoundSettings()

export function saveSoundSettings(next: SoundSettings): void {
  settings = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // A full or blocked storage keeps the setting for this session only.
  }
}

interface Tone {
  f: number
  to?: number
  dur: number
  peak: number
  at?: number
}
interface Noise {
  noise: true
  filter?: BiquadFilterType
  f: number
  q?: number
  dur: number
  peak: number
  at?: number
}
type Layer = Tone | Noise

const RECIPES: Record<SoundName, Layer[]> = {
  tap: [
    { f: 620, to: 480, dur: 0.05, peak: 0.22 },
    { noise: true, f: 2600, dur: 0.008, peak: 0.08 }
  ],
  toggle: [{ f: 440, to: 880, dur: 0.07, peak: 0.18 }],
  open: [
    { f: 330, to: 660, dur: 0.12, peak: 0.16 },
    { f: 495, to: 990, dur: 0.12, peak: 0.07, at: 0.02 }
  ],
  close: [{ f: 660, to: 330, dur: 0.1, peak: 0.16 }],
  send: [
    { f: 520, to: 1040, dur: 0.09, peak: 0.2 },
    { noise: true, filter: 'bandpass', f: 4200, q: 2, dur: 0.05, peak: 0.05 }
  ],
  success: [
    { f: 660, dur: 0.12, peak: 0.18 },
    { f: 990, dur: 0.18, peak: 0.16, at: 0.08 }
  ],
  error: [
    { f: 220, to: 180, dur: 0.16, peak: 0.22 },
    { f: 233, to: 190, dur: 0.16, peak: 0.14 }
  ],
  done: [
    { f: 523, dur: 0.22, peak: 0.16 },
    { f: 659, dur: 0.22, peak: 0.16, at: 0.09 },
    { f: 784, dur: 0.32, peak: 0.16, at: 0.18 }
  ],
  needs: [
    { f: 784, dur: 0.2, peak: 0.18 },
    { f: 659, dur: 0.28, peak: 0.18, at: 0.14 }
  ],
  listen: [
    { f: 587, dur: 0.1, peak: 0.18 },
    { f: 880, dur: 0.16, peak: 0.18, at: 0.08 }
  ],
  heard: [
    { f: 880, dur: 0.1, peak: 0.16 },
    { f: 587, dur: 0.16, peak: 0.16, at: 0.08 }
  ]
}

let ctx: AudioContext | null = null
let master: GainNode | null = null
let noiseBuffer: AudioBuffer | null = null

function audio(): AudioContext | null {
  if (!ctx) {
    if (typeof AudioContext === 'undefined') return null
    ctx = new AudioContext()
    master = ctx.createGain()
    master.connect(ctx.destination)
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = noiseBuffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function tone(
  ac: AudioContext,
  t: number,
  l: Tone,
  pitch: number,
  level: number,
  click: boolean
): void {
  const dur = click ? l.dur * 0.6 : l.dur
  const o = ac.createOscillator()
  o.type = click ? 'triangle' : 'sine'
  o.frequency.setValueAtTime(l.f * pitch, t)
  if (l.to) o.frequency.exponentialRampToValueAtTime(l.to * pitch, t + dur * 0.6)
  const g = ac.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(l.peak * level * (click ? 0.8 : 1), t + 0.004)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(master!)
  o.start(t)
  o.stop(t + dur + 0.03)
}

function noise(ac: AudioContext, t: number, l: Omit<Noise, 'noise'>, level: number): void {
  const s = ac.createBufferSource()
  s.buffer = noiseBuffer
  const filter = ac.createBiquadFilter()
  filter.type = l.filter ?? 'lowpass'
  filter.frequency.value = l.f
  filter.Q.value = l.q ?? 0.7
  const g = ac.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(l.peak * level, t + 0.002)
  g.gain.exponentialRampToValueAtTime(0.0001, t + l.dur)
  s.connect(filter).connect(g).connect(master!)
  s.start(t, Math.random() * 0.5)
  s.stop(t + l.dur + 0.03)
}

/** Plays a sound whatever the settings say: for Settings → Sound's own buttons. */
export function playSound(name: SoundName, style: SoundSettings['style'] = settings.style): void {
  const ac = audio()
  if (!ac || !master) return
  master.gain.value = settings.volume * 0.5
  const click = style === 'click'
  const pitch = 1 + (Math.random() * 2 - 1) * 0.04
  const level = 1 + (Math.random() * 2 - 1) * 0.1
  const t0 = ac.currentTime + 0.005
  if (click) noise(ac, t0, { filter: 'bandpass', f: 3600, q: 7, dur: 0.012, peak: 0.3 }, level)
  for (const layer of RECIPES[name]) {
    const t = t0 + (layer.at ?? 0)
    if ('noise' in layer) noise(ac, t, layer, level)
    else tone(ac, t, layer, pitch, level, click)
  }
}

/** A sound on an action: only when "Sound on actions" is on. */
export function actionSound(name: SoundName): void {
  if (settings.actions) playSound(name)
}

/** Which sound a click makes: a control can name its own with `data-sound`. */
function soundFor(target: Element): SoundName | null {
  // `data-sound="none"` keeps a control quiet (Settings → Sound plays its own).
  const named = target.closest<HTMLElement>('[data-sound]')?.dataset.sound
  if (named !== undefined) return named in RECIPES ? (named as SoundName) : null
  const control = target.closest<HTMLElement>('button, a[href], input, select, [role="tab"]')
  if (!control || control.matches(':disabled, [aria-disabled="true"]')) return null
  if (control instanceof HTMLInputElement) {
    return control.type === 'checkbox' || control.type === 'radio' ? 'toggle' : null
  }
  if (control instanceof HTMLSelectElement) return null
  if (control.matches('.btn-primary')) return 'success'
  return 'tap'
}

/** One listener for the whole window, so no screen has to remember to make a sound. */
export function listenForActionSounds(): () => void {
  const onClick = (e: MouseEvent): void => {
    if (!settings.actions || !(e.target instanceof Element)) return
    const name = soundFor(e.target)
    if (name) playSound(name)
  }
  document.addEventListener('click', onClick, true)
  return () => document.removeEventListener('click', onClick, true)
}

/**
 * Done and needs you, from the engine's events: only for a change seen while the app
 * runs (not tasks loaded at start), and only when Titan117 isn't the window in front.
 */
const seen = new Map<string, TaskStatus>()
const asked = new Set<string>()

export function eventSound(event: EngineEvent): void {
  let name: SoundName | null = null
  if (event.type === 'task') {
    const before = seen.get(event.task.id)
    seen.set(event.task.id, event.task.status)
    const wasWorking = before === 'running' || before === 'waiting'
    if (wasWorking && event.task.status === 'done') name = 'done'
    else if (wasWorking && event.task.status === 'error') name = 'error'
  } else if (event.type === 'approval' && event.approval.status === 'pending') {
    if (!asked.has(event.approval.id)) name = 'needs'
    asked.add(event.approval.id)
  }
  if (name && settings.tasks && !document.hasFocus()) playSound(name)
}
