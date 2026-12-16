/**
 * Saved site logins for recordings (feature 8.5; decisions §61): a user name
 * and password per site, encrypted by the OS keychain (Electron's
 * safeStorage) like the API keys, in one file. A recording never holds a
 * password: its step says "the saved login for this site" and the engine
 * fills it in at replay, only on that site.
 *
 * Never sent to our servers (decisions §32), to a model, or back to the
 * window: the window learns only which sites have a login.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { DEFAULT_PROFILE_ID, encodeLoginKey, isProfileId } from '../../engine/lib/browser-profiles'
import type { Keychain } from './keys'

const HOST =
  /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/
export const MAX_LOGINS = 100

export interface SiteLogin {
  username: string
  password: string
}

export type LoginResult = { ok: true } | { ok: false; problem: string }

/** A site as the user typed it (an address or a host) as a bare host name, or null. */
export function siteOf(input: unknown): string | null {
  if (typeof input !== 'string') return null
  let host = input.trim().toLowerCase()
  try {
    if (/^https?:\/\//.test(host)) host = new URL(host).hostname
  } catch {
    return null
  }
  host = host.replace(/^www\./, '').replace(/\/.*$/, '')
  return HOST.test(host) ? host : null
}

export class SiteLogins {
  private readonly file: string

  constructor(
    private readonly dataDir: string,
    private readonly keychain: Keychain | null
  ) {
    this.file = join(dataDir, 'site-logins.bin')
  }

  /** Every login, for the engine only. Default-profile sites keep their old keys. */
  all(): Record<string, SiteLogin> {
    const out: Record<string, SiteLogin> = {}
    for (const [profile, sites] of Object.entries(this.read())) {
      if (!isProfileId(profile)) continue
      for (const [site, login] of Object.entries(sites))
        if (HOST.test(site)) out[encodeLoginKey(profile, site)] = login
    }
    return out
  }

  /** Which sites have a login, with the user name and profile. Never a password. */
  saved(): { site: string; username: string; profile: string }[] {
    const out: { site: string; username: string; profile: string }[] = []
    for (const [profile, sites] of Object.entries(this.read())) {
      if (!isProfileId(profile)) continue
      for (const [site, login] of Object.entries(sites))
        if (HOST.test(site)) out.push({ site, username: login.username, profile })
    }
    return out.sort((a, b) => a.profile.localeCompare(b.profile) || a.site.localeCompare(b.site))
  }

  set(
    siteInput: unknown,
    username: unknown,
    password: unknown,
    profileInput?: unknown
  ): LoginResult {
    const site = siteOf(siteInput)
    if (!site)
      return { ok: false, problem: 'Give the site as an address, like portal.example.com.' }
    if (typeof username !== 'string' || !username.trim() || username.length > 300)
      return { ok: false, problem: 'Give the user name or email you sign in with.' }
    if (typeof password !== 'string' || !password || password.length > 1000)
      return { ok: false, problem: 'Give the password.' }
    const profile = this.profileOf(profileInput)
    if (!profile) return { ok: false, problem: 'That is not a browser profile on this laptop.' }
    if (!this.keychain)
      return {
        ok: false,
        problem: 'This computer has no keychain Titan117 can use to keep logins safe.'
      }
    const stored = this.read()
    const bucket = stored[profile] ?? {}
    const count = Object.values(stored).reduce((sum, sites) => sum + Object.keys(sites).length, 0)
    if (!bucket[site] && count >= MAX_LOGINS)
      return { ok: false, problem: `There are already ${MAX_LOGINS} saved logins.` }
    bucket[site] = { username: username.trim(), password }
    stored[profile] = bucket
    this.write(stored)
    return { ok: true }
  }

  remove(siteInput: unknown, profileInput?: unknown): boolean {
    const site = siteOf(siteInput)
    const profile = this.profileOf(profileInput)
    if (!site || !profile || !this.keychain) return false
    const stored = this.read()
    if (!stored[profile]?.[site]) return false
    delete stored[profile][site]
    if (!Object.keys(stored[profile]).length) delete stored[profile]
    this.write(stored)
    return true
  }

  private profileOf(input: unknown): string | null {
    if (input === undefined || input === null || input === '') return DEFAULT_PROFILE_ID
    const id = String(input)
    return isProfileId(id) ? id : null
  }

  /** Profiles, then sites. An older file is one flat list: that is Titan's profile. */
  private read(): Record<string, Record<string, SiteLogin>> {
    if (!this.keychain) return {}
    try {
      const parsed = JSON.parse(this.keychain.decrypt(readFileSync(this.file))) as Record<
        string,
        SiteLogin | Record<string, SiteLogin>
      >
      const first = Object.values(parsed)[0]
      if (first && typeof first === 'object' && 'username' in first && 'password' in first) {
        const flat: Record<string, SiteLogin> = {}
        for (const [site, login] of Object.entries(parsed))
          if (this.loginOk(site, login)) flat[site] = login as SiteLogin
        return { [DEFAULT_PROFILE_ID]: flat }
      }
      const out: Record<string, Record<string, SiteLogin>> = {}
      for (const [profile, sites] of Object.entries(parsed)) {
        if (!isProfileId(profile) || !sites || typeof sites !== 'object') continue
        const bucket: Record<string, SiteLogin> = {}
        for (const [site, login] of Object.entries(sites as Record<string, SiteLogin>))
          if (this.loginOk(site, login)) bucket[site] = login
        if (Object.keys(bucket).length) out[profile] = bucket
      }
      return out
    } catch {
      // None saved, saved under another OS user, or damaged.
      return {}
    }
  }

  private loginOk(site: string, login: unknown): login is SiteLogin {
    const row = login as SiteLogin | undefined
    return HOST.test(site) && typeof row?.username === 'string' && typeof row?.password === 'string'
  }

  private write(stored: Record<string, Record<string, SiteLogin>>): void {
    if (!this.keychain) return
    if (!Object.keys(stored).length) {
      rmSync(this.file, { force: true })
      return
    }
    mkdirSync(this.dataDir, { recursive: true })
    writeFileSync(this.file, this.keychain.encrypt(JSON.stringify(stored)))
  }
}
