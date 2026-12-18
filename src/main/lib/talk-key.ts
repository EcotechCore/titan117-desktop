/**
 * The talk key (decisions §92.7): a shortcut that works in any app and starts
 * listening. Off until the user turns it on in Settings → Computer use. While
 * it is off no shortcut is registered, so nothing can start the microphone.
 *
 * No Electron here: the shortcut calls come in from the main process, so the
 * rules can be tested as they are.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'

import { DEFAULT_TALK_SHORTCUT, isScreenShortcut } from '../../shared/shortcut'

export interface TalkKeySettings {
  on: boolean
  shortcut: string
}

export const DEFAULT_TALK_KEY: TalkKeySettings = { on: false, shortcut: DEFAULT_TALK_SHORTCUT }

/** Windows' own answer on the microphone for desktop apps; `unknown` where it can't be read. */
export type Microphone = 'granted' | 'denied' | 'unknown'

export interface TalkKeyView extends TalkKeySettings {
  /** False when another app holds the keys, so pressing them does nothing here. */
  registered: boolean
  microphone: Microphone
  error?: string
}

const FILE = 'talk-key.json'

export function readTalkKey(dataDir: string): TalkKeySettings {
  try {
    const raw = JSON.parse(readFileSync(join(dataDir, FILE), 'utf8')) as Partial<TalkKeySettings>
    return {
      // Only an exact `true` turns it on: a damaged file means off.
      on: raw.on === true,
      shortcut: isScreenShortcut(raw.shortcut) ? raw.shortcut : DEFAULT_TALK_KEY.shortcut
    }
  } catch {
    return { ...DEFAULT_TALK_KEY }
  }
}

/** The settings after a change from the window; anything not valid is refused. */
export function changeTalkKey(
  current: TalkKeySettings,
  next: unknown
): TalkKeySettings | { error: string } {
  if (!next || typeof next !== 'object') return { error: 'Nothing to change.' }
  const { on, shortcut } = next as { on?: unknown; shortcut?: unknown }
  if (on !== undefined && typeof on !== 'boolean') return { error: 'On or off?' }
  if (shortcut !== undefined && !isScreenShortcut(shortcut))
    return {
      error:
        'Use Ctrl, Alt or ⌘ (Shift may be added) and one more key, for example Ctrl + Alt + Space.'
    }
  return {
    on: on ?? current.on,
    shortcut: (shortcut as string | undefined) ?? current.shortcut
  }
}

export function writeTalkKey(dataDir: string, settings: TalkKeySettings): void {
  mkdirSync(dataDir, { recursive: true })
  writeFileSync(join(dataDir, FILE), JSON.stringify(settings))
}

export interface TalkKeyDeps {
  read(): TalkKeySettings
  write(settings: TalkKeySettings): void
  /** The system's shortcuts (Electron's `globalShortcut`). */
  shortcuts: {
    register(accelerator: string, pressed: () => void): boolean
    unregister(accelerator: string): void
  }
  /** The key was pressed: the window starts or stops listening. */
  pressed(): void
  microphone(): Microphone
  changed?(view: TalkKeyView): void
}

export interface TalkKey {
  view(): TalkKeyView
  set(next: unknown): TalkKeyView
  stop(): void
}

export function createTalkKey(deps: TalkKeyDeps): TalkKey {
  let settings = deps.read()
  let registered: string | null = null

  function view(): TalkKeyView {
    return { ...settings, registered: registered !== null, microphone: deps.microphone() }
  }

  function unregister(): void {
    if (registered) deps.shortcuts.unregister(registered)
    registered = null
  }

  function register(): void {
    unregister()
    // Off: no shortcut exists, so no key press can reach the microphone.
    if (!settings.on) return
    try {
      if (deps.shortcuts.register(settings.shortcut, () => deps.pressed()))
        registered = settings.shortcut
    } catch {
      registered = null
    }
  }

  register()

  return {
    view,
    set(next) {
      const result = changeTalkKey(settings, next)
      if ('error' in result) return { ...view(), error: result.error }
      settings = result
      deps.write(settings)
      register()
      const now = view()
      deps.changed?.(now)
      return now
    },
    stop: unregister
  }
}
