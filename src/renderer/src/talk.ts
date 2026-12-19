/**
 * The talk key in the window (decisions §92.7). The key works in any app; the
 * main process tells the window it was pressed, and only then is the
 * microphone opened. Listening stops when the key is pressed again or after
 * four seconds of quiet (decisions §99: long enough to think mid-sentence). The sound becomes text on this laptop (Whisper, in the
 * engine) and is then let go: it is never written anywhere. The text starts a
 * task as if it was typed here.
 */
import type { Recording } from './voice'

export type TalkState = 'off' | 'listening' | 'transcribing'

/** Quiet for this long after speech ends the listening. */
export const QUIET_MS = 4000
/** Nothing said at all for this long: Titan stops listening and starts nothing. */
export const NOTHING_MS = 12_000
/** However long someone talks, listening ends here. */
export const LONGEST_MS = 120_000
/** The microphone's level (0 to 1, as `Recording.level` gives it) that counts as speech. */
export const SPEECH_LEVEL = 0.12
/** The start sound itself is not speech. */
const SOUND_MS = 400
const TICK_MS = 100

export const HEARD_NOTHING = 'Titan heard nothing.'
export const NO_MICROPHONE =
  'Titan can’t use the microphone. Allow it in Windows Settings → Privacy & security → Microphone (“Let desktop apps access your microphone”).'
export const NOT_UNDERSTOOD = 'Titan couldn’t turn that into text. Try again.'

export interface TalkDeps {
  record(): Promise<Recording>
  /** The recording (16 kHz mono, base64) to text, on this laptop. */
  transcribe(pcm16: string): Promise<string>
  /** Starts a task with the words Titan heard. */
  start(text: string): Promise<void> | void
  sound(name: 'listen' | 'heard' | 'error'): void
  /** What the window and Titan's mark on the screen show. `note` is said once, when it ends. */
  show(state: TalkState, note?: string): void
  now?(): number
  every?(run: () => void, ms: number): () => void
}

export interface Talk {
  /** The talk key was pressed. */
  press(): Promise<void>
  state(): TalkState
  /** Stop without starting anything (the window is closing). */
  cancel(): void
}

/** What Whisper writes for no speech at all: "[BLANK_AUDIO]", "(silence)", "[Music]"… */
export function heardText(raw: string): string {
  const text = raw.replace(/\s+/g, ' ').trim()
  if (/^([[(][^\])]*[\])]\s*)+$/.test(text)) return ''
  return /[\p{L}\p{N}]/u.test(text) ? text : ''
}

export function createTalk(deps: TalkDeps): Talk {
  const now = deps.now ?? (() => Date.now())
  const every =
    deps.every ??
    ((run, ms) => {
      const timer = setInterval(run, ms)
      return () => clearInterval(timer)
    })
  let state: TalkState = 'off'
  let recording: Recording | null = null
  let stopTicking: (() => void) | null = null
  /** Pressed again before the microphone had opened. */
  let stopAsked = false
  let began = 0
  let lastSpeech = 0
  let spoke = false

  /** No longer listening (cancelled while the microphone was opening). */
  const gone = (): boolean => state !== 'listening'

  function set(next: TalkState, note?: string): void {
    state = next
    deps.show(next, note)
  }

  function letGo(): void {
    stopTicking?.()
    stopTicking = null
    recording?.cancel()
    recording = null
  }

  async function finish(): Promise<void> {
    const taken = recording
    stopTicking?.()
    stopTicking = null
    recording = null
    if (!taken) return set('off')
    if (!spoke) {
      taken.cancel()
      deps.sound('error')
      return set('off', HEARD_NOTHING)
    }
    set('transcribing')
    try {
      const text = heardText(await deps.transcribe(await taken.stop()))
      if (!text) {
        deps.sound('error')
        return set('off', HEARD_NOTHING)
      }
      deps.sound('heard')
      await deps.start(text)
      set('off')
    } catch {
      deps.sound('error')
      set('off', NOT_UNDERSTOOD)
    }
  }

  function tick(): void {
    if (state !== 'listening' || !recording) return
    const at = now()
    if (at - began >= SOUND_MS && recording.level() >= SPEECH_LEVEL) {
      spoke = true
      lastSpeech = at
    }
    if (
      (spoke && at - lastSpeech >= QUIET_MS) ||
      (!spoke && at - began >= NOTHING_MS) ||
      at - began >= LONGEST_MS
    )
      void finish()
  }

  return {
    state: () => state,

    async press() {
      // One thing at a time: while the words become text a press starts nothing, and
      // while listening the only press that counts is the one that stops it.
      if (state === 'transcribing') return
      if (state === 'listening') {
        if (stopAsked) return
        if (!recording) stopAsked = true
        else await finish()
        return
      }
      stopAsked = false
      spoke = false
      set('listening')
      deps.sound('listen')
      try {
        recording = await deps.record()
      } catch {
        deps.sound('error')
        return set('off', NO_MICROPHONE)
      }
      // Cancelled, or pressed again, while the microphone was opening.
      if (gone() || stopAsked) {
        letGo()
        if (!gone()) set('off')
        return
      }
      began = now()
      lastSpeech = began
      stopTicking = every(tick, TICK_MS)
    },

    cancel() {
      letGo()
      if (state !== 'off') set('off')
    }
  }
}

/** The part of the preload bridge the talk key needs: listening returns how to stop. */
export interface TalkKeyBridge {
  onPressed(listener: () => void): () => void
}

/**
 * The key reaches one controller. The answer undoes it: the window's mount effect runs
 * twice in development (React StrictMode), and a listener left behind would start a
 * second task from the same press.
 */
export function wireTalkKey(bridge: TalkKeyBridge, talk: Talk, ready: () => boolean): () => void {
  const off = bridge.onPressed(() => {
    if (ready()) void talk.press()
  })
  return () => {
    off()
    talk.cancel()
  }
}
