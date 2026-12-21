/**
 * Active, credentialed testing for the red-team agent (decisions §103 Step 2,
 * §104). This is the offensive half: it sends real requests that try to break
 * access control and business rules, and reports what got through.
 *
 * It is a deterministic executor — the red-team agent's model is the brain
 * (Job 2, §103.5): it crafts the probes (which object ids to swap, which role to
 * drop, which quantity to make negative) and passes them here; this file just
 * runs them safely and judges the results. That keeps the offensive generation
 * on the model (gated to a local model or the user's own key, never our credits,
 * §104) and keeps this file fully testable with a fake network.
 *
 * Safety (enforced by the tool that calls this, `security-active.ts`): one
 * ownership-verified or local host at a time, through the task network policy,
 * rate-limited, no bulk host lists. Findings never leave the laptop (§103.9).
 */
import { finding, type Finding } from './findings'
import { hostOf } from './ownership'

export type ActiveCategory = 'access-control' | 'privilege-escalation' | 'business-logic'
export const ACTIVE_CATEGORIES: ActiveCategory[] = [
  'access-control',
  'privilege-escalation',
  'business-logic'
]

/** One request in a probe: a path on the target host (or a full URL to the SAME host). */
export interface ProbeRequest {
  method?: string
  path: string
  headers?: Record<string, string>
  body?: string
}

export interface Probe {
  /** A short label for the finding, e.g. "Read order 1002 as user B". */
  name: string
  /** The attack request (as another user, with a dropped role, or a tampered value). */
  request: ProbeRequest
  /** An optional legitimate request to compare against (same data reachable without authority). */
  baseline?: ProbeRequest
  /**
   * A substring whose presence in the attack response confirms the attack worked
   * (e.g. the other user's email). Keeps a bare 200 from being a false positive.
   */
  successIndicator?: string
  /** The model's note on why this is a probe; shown in the finding. */
  note?: string
}

export interface ActiveNet {
  fetch(url: string, init?: RequestInit): Promise<Response>
}

export const MAX_PROBES = 50
export const PROBE_DELAY_MS = 300
const MAX_BODY = 20_000

export class DifferentHostError extends Error {}

/** The origin (scheme + host + port) of the target; defaults to https. */
function originOf(target: string): string {
  const raw = target.trim()
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `http://${raw}`
  const url = new URL(withScheme)
  return url.origin
}

/** Resolve a probe path against the target origin; refuse a jump to another host (no bulk). */
function sameHostUrl(origin: string, host: string, path: string): string {
  const url = new URL(path, origin + '/')
  if (url.hostname.toLowerCase() !== host)
    throw new DifferentHostError(
      `Probe path points at ${url.hostname}, not the verified host ${host}. One owned host at a time.`
    )
  return url.toString()
}

interface Sent {
  status: number
  body: string
}

async function send(
  net: ActiveNet,
  origin: string,
  host: string,
  req: ProbeRequest
): Promise<Sent> {
  const url = sameHostUrl(origin, host, req.path)
  const res = await net.fetch(url, {
    method: req.method ?? 'GET',
    headers: req.headers,
    body: req.body,
    redirect: 'manual'
  })
  const body = (await res.text().catch(() => '')).slice(0, MAX_BODY)
  return { status: res.status, body }
}

const ok2xx = (status: number): boolean => status >= 200 && status < 300

/** Does the attack response show the attack succeeded, for a request that should have been denied? */
function brokeAccess(probe: Probe, attack: Sent, baseline: Sent | null): boolean {
  if (!ok2xx(attack.status)) return false
  if (probe.successIndicator) return attack.body.includes(probe.successIndicator)
  // With a baseline, the unauthorized request returning the same payload is the tell.
  if (baseline && ok2xx(baseline.status))
    return attack.body.length > 0 && attack.body === baseline.body
  // No indicator and no baseline: a 2xx with a non-empty body is suggestive, not proof.
  return attack.body.trim().length > 0
}

/** For business logic: the invalid action was accepted when it should have been rejected. */
function wasAccepted(probe: Probe, attack: Sent): boolean {
  if (!ok2xx(attack.status)) return false
  if (probe.successIndicator) return attack.body.includes(probe.successIndicator)
  return true
}

const META: Record<
  ActiveCategory,
  { rule: string; title: string; cwe: string; owasp: string; vector: string; impact: string }
> = {
  'access-control': {
    rule: 'TTN-ACTIVE-BOLA',
    title: 'Broken object-level authorization (IDOR/BOLA)',
    cwe: 'CWE-639',
    owasp: 'API1:2023 Broken Object Level Authorization',
    vector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:N',
    impact: 'A user can read or change another user\u2019s data by changing an identifier.'
  },
  'privilege-escalation': {
    rule: 'TTN-ACTIVE-BFLA',
    title: 'Privilege escalation / broken function-level authorization (BFLA)',
    cwe: 'CWE-269',
    owasp: 'API5:2023 Broken Function Level Authorization',
    vector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:C/C:H/I:H/A:H',
    impact: 'A lower-privilege user can perform an action reserved for a higher role.'
  },
  'business-logic': {
    rule: 'TTN-ACTIVE-BUSL',
    title: 'Business-logic abuse',
    cwe: 'CWE-840',
    owasp: 'OWASP WSTG-BUSL Business Logic Testing',
    vector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:L/I:H/A:N',
    impact:
      'An invalid or out-of-sequence action is accepted (e.g. negative quantity, skipped step).'
  }
}

function toFinding(
  category: ActiveCategory,
  probe: Probe,
  url: string,
  attack: Sent
): Omit<Finding, 'id'> {
  const m = META[category]
  return finding({
    source: 'active',
    rule: m.rule,
    title: `${m.title}: ${probe.name}`,
    vector: m.vector,
    cwe: m.cwe,
    owasp: m.owasp,
    asset: url,
    description:
      `${probe.note ? probe.note + ' ' : ''}The ${category} probe "${probe.name}" returned ` +
      `HTTP ${attack.status} and the expected authorization or validation did not stop it.`,
    poc:
      `${(probe.request.method ?? 'GET').toUpperCase()} ${url}` +
      (probe.request.body ? `\n(body) ${probe.request.body.slice(0, 500)}` : '') +
      `\n\u2192 HTTP ${attack.status}`,
    impact: m.impact,
    remediation:
      category === 'business-logic'
        ? 'Validate every business rule on the server (quantities, state transitions, prices); never trust the client.'
        : 'Check on the server that the caller is authorized for this exact object and action on every request, not just in the UI.'
  })
}

export interface ActiveResult {
  findings: Omit<Finding, 'id'>[]
  /** The probes that confirmed a flaw: recorded so a retest can replay them free (§103.7). */
  vulnerableProbes: Probe[]
  /** How many requests were sent (for rate-limit accounting and tests). */
  requests: number
}

/**
 * Run the probes for one category against one host. `delay` is injectable so
 * tests don't wait; in the tool it is the real rate-limit pause.
 */
export async function runActive(
  net: ActiveNet,
  input: { target: string; category: ActiveCategory; probes: Probe[] },
  opts: { delay?: (ms: number) => Promise<void>; delayMs?: number } = {}
): Promise<ActiveResult> {
  const origin = originOf(input.target)
  const host = hostOf(input.target)
  const delay = opts.delay ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const delayMs = opts.delayMs ?? PROBE_DELAY_MS
  const probes = input.probes.slice(0, MAX_PROBES)
  const findings: Omit<Finding, 'id'>[] = []
  const vulnerableProbes: Probe[] = []
  let requests = 0

  for (const probe of probes) {
    if (requests > 0) await delay(delayMs)
    const attack = await send(net, origin, host, probe.request)
    requests++
    let baseline: Sent | null = null
    if (probe.baseline) {
      await delay(delayMs)
      baseline = await send(net, origin, host, probe.baseline)
      requests++
    }
    const vulnerable =
      input.category === 'business-logic'
        ? wasAccepted(probe, attack)
        : brokeAccess(probe, attack, baseline)
    if (vulnerable) {
      const url = sameHostUrl(origin, host, probe.request.path)
      findings.push(toFinding(input.category, probe, url, attack))
      vulnerableProbes.push(probe)
    }
  }

  return { findings, vulnerableProbes, requests }
}
