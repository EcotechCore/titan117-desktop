// Settings → Voice (decisions §100.8): read answers aloud (off by default) and the language
// you speak (Automatic, or one chosen). Kept in this window's storage, on this computer, like
// the sound settings. No React here, so the tests can run it in Node.
import { spokenLanguage } from '../../shared/languages'
import type { TalkBarState, TalkBarView } from '../../shared/talk-bar'

export interface VoiceSettings {
  /** A talk-key task's short answers and questions are read with Windows' own voices. */
  readAloud: boolean
  /** 'auto' (Whisper guesses) or a language's code. */
  language: string
}

export const DEFAULT_VOICE: VoiceSettings = { readAloud: false, language: 'auto' }

const KEY = 'titan117.voice'

interface Storage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export function readVoiceSettings(storage: Storage | null = globalStorage()): VoiceSettings {
  try {
    const raw = JSON.parse(storage?.getItem(KEY) ?? 'null') as Partial<VoiceSettings> | null
    return {
      // Only an exact true turns reading aloud on.
      readAloud: raw?.readAloud === true,
      language: spokenLanguage(raw?.language) ? (raw!.language as string) : 'auto'
    }
  } catch {
    return { ...DEFAULT_VOICE }
  }
}

export function saveVoiceSettings(
  next: VoiceSettings,
  storage: Storage | null = globalStorage()
): void {
  storage?.setItem(KEY, JSON.stringify(readVoiceSettingsFrom(next)))
}

function readVoiceSettingsFrom(v: VoiceSettings): VoiceSettings {
  return {
    readAloud: v.readAloud === true,
    language: spokenLanguage(v.language) ? v.language : 'auto'
  }
}

function globalStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** The language for Whisper and the task, or nothing for Automatic. */
export function chosenLanguage(settings: VoiceSettings): string | undefined {
  return spokenLanguage(settings.language)?.code
}

/** Longer answers aren't read aloud: they are for reading in the window. */
export const MAX_SPOKEN_CHARS = 600

/**
 * What of an answer is read aloud: its text without Markdown, or null when there's nothing
 * to read or it is too long to be a short answer or question.
 */
export function spokenAnswer(markdown: string): string | null {
  const text = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+/gm, '')
    .replace(/[*_~|]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!/[\p{L}\p{N}]/u.test(text) || text.length > MAX_SPOKEN_CHARS) return null
  return text
}

/** The talk bar's view (decisions §100.5) for the window's talk state. */
export function talkBarView(input: {
  state: TalkBarState
  level?: number
  heard?: string
  draft?: boolean
  note?: string
  shortcut?: string
}): TalkBarView {
  return {
    state: input.state,
    level: input.level ?? 0,
    heard: input.heard ?? '',
    draft: input.draft ?? false,
    note: input.note ?? '',
    shortcut: input.shortcut ?? ''
  }
}

/** Esc stops what the bar shows, in any app, only while it listens or reads aloud. */
export function barTakesEsc(view: TalkBarView | null): boolean {
  return (
    !!view &&
    (view.state === 'listening' || view.state === 'transcribing' || view.state === 'speaking')
  )
}
