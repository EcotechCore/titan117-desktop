/**
 * The "Ask about the screen" settings (decisions §80): whether the shortcut is
 * on and which keys it is. A small JSON file in the app's data folder, read
 * with care so a broken file means the defaults, never a crash.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'

import { DEFAULT_SCREEN_SHORTCUT, isScreenShortcut } from '../../shared/shortcut'

export interface ScreenAskSettings {
  on: boolean
  shortcut: string
}

export const DEFAULT_SCREEN_ASK: ScreenAskSettings = { on: true, shortcut: DEFAULT_SCREEN_SHORTCUT }

const FILE = 'screen-ask.json'

export function readScreenAsk(dataDir: string): ScreenAskSettings {
  try {
    const raw = JSON.parse(readFileSync(join(dataDir, FILE), 'utf8')) as Partial<ScreenAskSettings>
    return {
      on: typeof raw.on === 'boolean' ? raw.on : DEFAULT_SCREEN_ASK.on,
      shortcut: isScreenShortcut(raw.shortcut) ? raw.shortcut : DEFAULT_SCREEN_ASK.shortcut
    }
  } catch {
    return { ...DEFAULT_SCREEN_ASK }
  }
}

/** The settings after a change from the window; anything not valid is refused. */
export function changeScreenAsk(
  current: ScreenAskSettings,
  next: unknown
): ScreenAskSettings | { error: string } {
  if (!next || typeof next !== 'object') return { error: 'Nothing to change.' }
  const { on, shortcut } = next as { on?: unknown; shortcut?: unknown }
  if (on !== undefined && typeof on !== 'boolean') return { error: 'On or off?' }
  if (shortcut !== undefined && !isScreenShortcut(shortcut))
    return {
      error:
        'Use Ctrl, Alt or ⌘ (Shift may be added) and one more key, for example Ctrl + Shift + Space.'
    }
  return {
    on: on ?? current.on,
    shortcut: (shortcut as string | undefined) ?? current.shortcut
  }
}

export function writeScreenAsk(dataDir: string, settings: ScreenAskSettings): void {
  mkdirSync(dataDir, { recursive: true })
  writeFileSync(join(dataDir, FILE), JSON.stringify(settings))
}

/** A picture the overlay hands back: a PNG or JPEG data URL a little under the engine's limit. */
export function isCropDataUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length < 2_500_000 &&
    /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
  )
}
