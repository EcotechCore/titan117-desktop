// The app's theme (decisions §98): Light, Dark or the system's, kept on this computer in the
// window's own storage. Applied before the first paint (main.tsx), so nothing flashes.

export type ThemeChoice = 'light' | 'dark' | 'system'
export type Theme = 'light' | 'dark'

export const THEME_KEY = 'titan117.theme'
export const THEME_CHOICES: readonly ThemeChoice[] = ['light', 'dark', 'system']

/** A stored value, or System when there is none or it isn't one we know. */
export function readThemeChoice(stored: string | null | undefined): ThemeChoice {
  return THEME_CHOICES.includes(stored as ThemeChoice) ? (stored as ThemeChoice) : 'system'
}

export function resolveTheme(choice: ThemeChoice, systemDark: boolean): Theme {
  if (choice === 'system') return systemDark ? 'dark' : 'light'
  return choice
}

function systemDark(): boolean {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
}

export function themeChoice(): ThemeChoice {
  try {
    return readThemeChoice(window.localStorage.getItem(THEME_KEY))
  } catch {
    return 'system'
  }
}

/** The theme on screen now. */
export function currentTheme(): Theme {
  return document.documentElement.dataset['theme'] === 'dark' ? 'dark' : 'light'
}

const listeners = new Set<(theme: Theme) => void>()

/** Called when the theme on screen changes (the bloub marks repaint their ink). */
export function onThemeChange(listener: (theme: Theme) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function apply(choice: ThemeChoice): void {
  const theme = resolveTheme(choice, systemDark())
  const root = document.documentElement
  const changed = root.dataset['theme'] !== theme
  root.dataset['theme'] = theme
  // The window buttons and the overlays follow too (main process, nativeTheme).
  void window.titan117?.appearance?.setTheme(choice)
  if (changed) listeners.forEach((listener) => listener(theme))
}

export function setThemeChoice(choice: ThemeChoice): void {
  try {
    window.localStorage.setItem(THEME_KEY, choice)
  } catch {
    // Storage can be off; the choice still holds until the window closes.
  }
  apply(choice)
}

/** Apply the stored choice now, and follow the system while the choice is System. */
export function startTheme(): void {
  apply(themeChoice())
  window
    .matchMedia?.('(prefers-color-scheme: dark)')
    .addEventListener?.('change', () => apply(themeChoice()))
}

/** A token's value now, e.g. `--ink`, for drawings that need a colour rather than a variable. */
export function token(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return value || fallback
}
