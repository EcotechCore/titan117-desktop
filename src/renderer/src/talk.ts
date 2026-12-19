/**
 * The talk key in the window (decisions §92.7). The key works in any app; the
 * main process tells the window it was pressed, and only then is the
 * microphone opened. Listening stops when the key is pressed again or after
 * four seconds of quiet (decisions §99: long enough to think mid-sentence). The sound becomes text on this laptop (Whisper, in the
 * engine) and is then let go: it is never written anywhere. The text starts a
 * task as if it was typed here.
 *
 * Early transcription (decisions §100.7, freefall's `audio/early.py`, MIT, ideas only):
 * once the user has been quiet for about half a second, what was said so far becomes text
 * at once, while listening goes on. It is shown as a draft. If they go on talking, the
 * draft is replaced by the next one. If they stay quiet, that text is the request: no
 * second transcription at the end, and when it ends a sentence the wait ends after 2 s of
 * quiet instead of 4 (our reading of "the 4-second wait ends early").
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
/** Quiet for this long after speech: what was said so far becomes text at once. */
export const EARLY_PAUSE_MS = 500
/** With an early text that ends a sentence and nothing said since, listening ends here. */
export const EARLY_DONE_MS = 2000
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
  /** What was heard so far, early (a draft) or final, for the talk bar (decisions §100.5). */
  heard?(text: string, draft: boolean): void
  /** The microphone's level, every tick while listening (the talk bar's live level). */
  level?(value: number): void
  now?(): number
  every?(run: () => void, ms: number): () => void
}

export interface Talk {
  /** The talk key was pressed. */
  press(): Promise<void>
  /** Send now (the talk bar): stop listening and start the task with what was heard. */
  sendNow(): Promise<void>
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
  /**
   * The early text (decisions §100.7): `forSpeech` is the moment of speech it covers up to;
   * it is the request only while nothing was said after it (`valid`).
   */
  let early: { pending: boolean; text: string; valid: boolean; forSpeech: number } = {
    pending: false,
    text: '',
    valid: false,
    forSpeech: -1
  }

  /** No longer listening (cancelled while the microphone was opening). */
  const gone = (): boolean => state !== 'listening'

  function set(next: TalkState, note?: string): void {
    state = next
    deps.show(next, note)
  }

  function letGo(): void {
    early = { pending: false, text: '', valid: false, forSpeech: -1 }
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
    // Nothing was said after the early text: it is the request, with no second transcription.
    const ready = early.valid && early.forSpeech === lastSpeech ? early.text : ''
    early = { pending: false, text: '', valid: false, forSpeech: -1 }
    if (ready) {
      taken.cancel()
      deps.heard?.(ready, false)
      deps.sound('heard')
      try {
        await deps.start(ready)
        return set('off')
      } catch {
        deps.sound('error')
        return set('off', NOT_UNDERSTOOD)
      }
    }
    set('transcribing')
    try {
      const text = heardText(await deps.transcribe(await taken.stop()))
      if (!text) {
        deps.sound('error')
        return set('off', HEARD_NOTHING)
      }
      deps.heard?.(text, false)
      deps.sound('heard')
      await deps.start(text)
      set('off')
    } catch {
      deps.sound('error')
      set('off', NOT_UNDERSTOOD)
    }
  }

  /** Quiet for about half a second: what was said so far becomes text now (§100.7). */
  function startEarly(taken: Recording): void {
    if (!taken.snapshot) return
    const forSpeech = lastSpeech
    early = { ...early, pending: true, forSpeech }
    void taken
      .snapshot()
      .then((pcm) => deps.transcribe(pcm))
      .then((raw) => {
        // Listening ended or started again meanwhile: this text belongs to nothing.
        if (recording !== taken || early.forSpeech !== forSpeech) return
        const text = heardText(raw)
        early = { pending: false, text, valid: !!text && lastSpeech === forSpeech, forSpeech }
        if (text) deps.heard?.(text, true)
      })
      .catch(() => {
        if (early.forSpeech === forSpeech) early = { ...early, pending: false, valid: false }
      })
  }

  function tick(): void {
    if (state !== 'listening' || !recording) return
    const at = now()
    const level = recording.level()
    deps.level?.(level)
    if (at - began >= SOUND_MS && level >= SPEECH_LEVEL) {
      spoke = true
      lastSpeech = at
      // They went on talking: the early text is a draft until the next pause replaces it.
      if (early.forSpeech !== lastSpeech) early = { ...early, valid: false }
    }
    if (
      spoke &&
      at - lastSpeech >= EARLY_PAUSE_MS &&
      !early.pending &&
      early.forSpeech !== lastSpeech
    )
      startEarly(recording)
    const sentence = /[.!?…。？！]["”')\]]*$/.test(early.text)
    if (
      (spoke && at - lastSpeech >= QUIET_MS) ||
      (spoke &&
        early.valid &&
        early.forSpeech === lastSpeech &&
        sentence &&
        at - lastSpeech >= EARLY_DONE_MS) ||
      (!spoke && at - began >= NOTHING_MS) ||
      at - began >= LONGEST_MS
    )
      void finish()
  }

  return {
    state: () => state,

    async sendNow() {
      if (state !== 'listening') return
      if (!recording) {
        stopAsked = true
        return
      }
      await finish()
    },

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
