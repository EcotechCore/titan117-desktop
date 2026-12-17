/**
 * A desktop app's saved password (decisions §89.9, §89.17). It is kept with the
 * saved logins, in the OS keychain, under a name made from the program's file:
 * `notes-exe.desktop-app`. The name is shaped like a site's so the same store
 * takes it. Shared by the engine (which fills it in) and the window (which
 * lists the apps); the password itself is in neither.
 */
export const APP_LOGIN_SUFFIX = '.desktop-app'

/** The name a desktop app's saved password is kept under. */
export function appLoginKey(path: string): string {
  const file = (path.split(/[\\/]/).pop() ?? '').toLowerCase()
  const clean = file.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return `${clean.slice(0, 40) || 'app'}${APP_LOGIN_SUFFIX}`
}

export function isAppLogin(site: string): boolean {
  return site.endsWith(APP_LOGIN_SUFFIX)
}

/** The program a key stands for, as well as the key still says: `notes.exe` from `notes-exe.desktop-app`. */
export function appLoginFile(key: string): string {
  const name = key.slice(0, isAppLogin(key) ? -APP_LOGIN_SUFFIX.length : undefined)
  return name.replace(/-(exe|app)$/, '.$1')
}
