/**
 * The "Ask about the screen" shortcut (decisions §80) in Electron's accelerator
 * form, e.g. `CommandOrControl+Shift+Space`. Shared by the main process, which
 * registers it, and the window, which records a new one from a key press.
 */

export const DEFAULT_SCREEN_SHORTCUT = 'CommandOrControl+Shift+Space'

/** The talk key (decisions §92.7): works in any app, off until turned on. */
export const DEFAULT_TALK_SHORTCUT = 'Control+Alt+Space'

const MODIFIERS = ['CommandOrControl', 'Command', 'Control', 'Alt', 'Shift', 'Super'] as const
/** A shortcut needs one of these: Shift alone would take a letter from every app. */
const STRONG = new Set(['CommandOrControl', 'Command', 'Control', 'Alt', 'Super'])
const KEY =
  /^([A-Z]|[0-9]|F([1-9]|1[0-9]|2[0-4])|Space|Tab|Insert|Home|End|PageUp|PageDown|Up|Down|Left|Right|Plus|[-=,./;'[\]\\`])$/

/** True for a shortcut we register: modifiers from the list, each once, then one key. */
export function isScreenShortcut(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 60) return false
  const parts = value.split('+')
  // "Plus" is the plus key; a bare "+" would split into empty parts.
  if (parts.some((p) => !p)) return false
  const key = parts.pop()!
  if (!KEY.test(key)) return false
  const seen = new Set<string>()
  for (const p of parts) {
    if (!(MODIFIERS as readonly string[]).includes(p) || seen.has(p)) return false
    seen.add(p)
  }
  return [...seen].some((m) => STRONG.has(m))
}

/** The key's name for a shortcut, from a KeyboardEvent's `code`; null for modifier keys. */
function keyOf(code: string): string | null {
  let m = /^Key([A-Z])$/.exec(code)
  if (m) return m[1]
  m = /^Digit([0-9])$/.exec(code)
  if (m) return m[1]
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return code
  const named: Record<string, string> = {
    Space: 'Space',
    Tab: 'Tab',
    Insert: 'Insert',
    Home: 'Home',
    End: 'End',
    PageUp: 'PageUp',
    PageDown: 'PageDown',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
    Minus: '-',
    Equal: '=',
    Comma: ',',
    Period: '.',
    Slash: '/',
    Semicolon: ';',
    Quote: "'",
    BracketLeft: '[',
    BracketRight: ']',
    Backslash: '\\',
    Backquote: '`'
  }
  return named[code] ?? null
}

/**
 * A shortcut from a key press in the settings, or null while only modifiers
 * are down or the combination isn't one we take. `mac` says whether Cmd is
 * the main modifier, so Ctrl on Windows and Cmd on a Mac both become
 * `CommandOrControl`.
 */
export function shortcutFromKeys(
  e: { code: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean },
  mac: boolean
): string | null {
  const key = keyOf(e.code)
  if (!key) return null
  const parts: string[] = []
  const main = mac ? e.metaKey : e.ctrlKey
  if (main) parts.push('CommandOrControl')
  if (mac && e.ctrlKey) parts.push('Control')
  if (!mac && e.metaKey) parts.push('Super')
  if (e.altKey) parts.push('Alt')
  if (e.shiftKey) parts.push('Shift')
  const shortcut = [...parts, key].join('+')
  return isScreenShortcut(shortcut) ? shortcut : null
}

/** The shortcut as people read it: "Ctrl + Shift + Space", "⌘ + Shift + Space". */
export function shortcutLabel(shortcut: string, mac: boolean): string {
  return shortcut
    .split('+')
    .map((p) =>
      p === 'CommandOrControl'
        ? mac
          ? '⌘'
          : 'Ctrl'
        : p === 'Command'
          ? '⌘'
          : p === 'Control'
            ? 'Ctrl'
            : p === 'Super'
              ? mac
                ? '⌘'
                : 'Win'
              : p === 'Alt' && mac
                ? 'Option'
                : p
    )
    .join(' + ')
}
