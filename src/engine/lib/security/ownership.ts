/**
 * Ownership verification for the red-team agent (decisions §103.3, §104). Before
 * any active, credentialed test touches a host, the user must prove they own it:
 *
 *   - localhost / 127.0.0.1 / ::1 — always owned, no proof (it's their machine).
 *   - any other host — a DNS TXT record `titan117-verify=<token>`, OR a file we
 *     name served over HTTPS at `/.well-known/titan117-verify.txt` containing the
 *     token. Either proves control of the host.
 *
 * The proof itself (host, token, time, 90-day expiry) is kept on the laptop by
 * the engine's SecurityAccess — no Convex table (§103.9). This file is only the
 * pure verification logic, so it is fully testable: the DNS resolver and the
 * fetch are injected (the tool passes the task network policy's fetch, so a
 * served-file probe still goes through the policy, security.md A3).
 *
 * No bulk target lists: callers verify one host at a time (§103.3).
 */

export const WELL_KNOWN_PATH = '/.well-known/titan117-verify.txt'

/** The host of a URL or a bare host string, lower-cased, without a port. */
export function hostOf(target: string): string {
  const raw = target.trim()
  const withScheme = /^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`
  try {
    return new URL(withScheme).hostname.toLowerCase()
  } catch {
    return raw.toLowerCase().replace(/^\[|\]$/g, '')
  }
}

/** localhost and the loopback addresses: always the user's own machine (§103.3). */
export function isLoopbackHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '')
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.localhost')
}

/** Looks up DNS TXT records for a host. */
export type ResolveTxt = (host: string) => Promise<string[][]>

/** The real DNS TXT lookup (node:dns lives in the lib layer, never in a tool). */
export async function defaultResolveTxt(host: string): Promise<string[][]> {
  const { resolveTxt } = await import('node:dns/promises')
  return resolveTxt(host)
}

/** A fetch that goes through the task's network policy. */
export type OwnershipFetch = (url: string, init?: RequestInit) => Promise<Response>

export interface VerifyResult {
  ok: boolean
  method: 'localhost' | 'dns-txt' | 'served-file' | null
  /** Why it failed, for the user. */
  reason: string | null
}

/**
 * Verify that `token` is published for `host`, by DNS TXT first, then the served
 * file. Loopback hosts pass without a token. Never throws for a missing record —
 * it returns ok:false with a reason.
 */
export async function verifyOwnership(
  host: string,
  token: string,
  deps: { resolveTxt: ResolveTxt; fetch: OwnershipFetch }
): Promise<VerifyResult> {
  const h = hostOf(host)
  if (isLoopbackHost(h)) return { ok: true, method: 'localhost', reason: null }

  // 1. DNS TXT record.
  try {
    const records = await deps.resolveTxt(h)
    const flat = records.map((parts) => parts.join('')).map((s) => s.trim())
    if (flat.some((value) => value === token || value.includes(token)))
      return { ok: true, method: 'dns-txt', reason: null }
  } catch {
    // No TXT record (or lookup failed): fall through to the served file.
  }

  // 2. A file served over HTTPS at the well-known path.
  try {
    const response = await deps.fetch(`https://${h}${WELL_KNOWN_PATH}`, {
      redirect: 'error'
    })
    if (response.ok) {
      const body = (await response.text()).trim()
      if (body === token || body.includes(token))
        return { ok: true, method: 'served-file', reason: null }
    }
  } catch {
    // Not served, or the request was blocked by the network policy.
  }

  return {
    ok: false,
    method: null,
    reason:
      `Could not verify you own ${h}. Add a DNS TXT record on ${h} containing "${token}", ` +
      `or serve that exact text at https://${h}${WELL_KNOWN_PATH}, then verify again. ` +
      `(localhost needs no proof.)`
  }
}
