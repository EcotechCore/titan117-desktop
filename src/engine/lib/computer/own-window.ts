/**
 * The task's own window (decisions §92.2). An app the user is using is never
 * taken from them: the task opens a window of its own in it and works only
 * there. This file says which apps count as in use, and how each kind of app
 * is asked for a new window. The helper enforces whose window is whose
 * (helper/computer/Own.cs).
 */
import { fileNames, type AppFacts } from './levels'

/** An app had "the user's keyboard or mouse in the last 60 seconds". */
export const IN_USE_MS = 60_000

/** One app window as the helper saw the user use it. */
export interface UsedWindow {
  hwnd: number
  path: string
  title?: string
  /** In front, or right behind Titan117's own window when that is in front. */
  front: boolean
  /** Milliseconds since the user's own mouse or keyboard last went to it; absent: not seen. */
  ago?: number
}

/** The programs the user is using right now, by path in small letters. */
export function appsInUse(windows: readonly UsedWindow[]): Set<string> {
  const used = new Set<string>()
  for (const w of windows) {
    if (!w.path) continue
    const recent = typeof w.ago === 'number' && w.ago >= 0 && w.ago <= IN_USE_MS
    if (w.front === true || recent) used.add(w.path.toLowerCase())
  }
  return used
}

/** Browsers built on Chromium: `--new-window` ("Launches URL in new browser window", chrome_switches.h). */
const CHROMIUM = new Set(['chrome', 'msedge', 'brave', 'vivaldi', 'chromium', 'thorium'])
/** Firefox and its kin: `--new-window <url>` (Firefox's command line parameters). */
const FIREFOX = new Set(['firefox', 'librewolf', 'waterfox', 'zen'])
/**
 * Office, by Microsoft's "Command-line switches for Microsoft Office products": Word `/w`
 * (a new instance with a blank document), Excel `/x` (a new instance), PowerPoint `/B` (a
 * new blank presentation).
 */
const OFFICE: Record<string, string[]> = {
  winword: ['/w'],
  excel: ['/x'],
  powerpnt: ['/B']
}
/** Started again, these open another window: Notepad and File Explorer. */
const AGAIN = new Set(['notepad', 'explorer'])

/**
 * How this app is asked for a window of its own: what it is started with (nothing, for
 * an app that opens another window when started again). Null: an app with one window
 * only, as far as we know. The task then waits for the user instead (decisions §92.2).
 * When an app here opens no new window after all, the helper says so and it is treated
 * the same way.
 */
export function newWindowArgs(facts: AppFacts): string[] | null {
  const all = fileNames(facts)
  if (all.some((n) => CHROMIUM.has(n))) return ['--new-window']
  if (all.some((n) => FIREFOX.has(n))) return ['--new-window', 'about:blank']
  for (const n of all) if (OFFICE[n]) return [...OFFICE[n]]
  if (all.some((n) => AGAIN.has(n))) return []
  return null
}
