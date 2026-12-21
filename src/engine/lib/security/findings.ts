/**
 * The security-testing agent's finding model (decisions §103, Step 1). One
 * shape for every scanner and recon check, so triage and the report (§103.6)
 * read them the same way. A finding is the user's own weakness: it is kept on
 * the laptop with the task and never leaves (§103.9); the task is marked
 * private the moment a scan reads the user's code or systems, so the network
 * policy blocks a finding from leaving in any web request (security.md A3).
 */

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info'

/** Where a finding came from, so the report can group by job and the UI can badge it. */
export type FindingSource =
  | 'dependencies' // OSV (§66.5)
  | 'secrets' // Gitleaks-style rules plus our own entropy (§35)
  | 'static' // our own ast-grep-style rules (§103.4)
  | 'recon' // our own nuclei-style config/recon templates (§103.4)
  | 'active' // red-team active credentialed testing (§103 Step 2, §104)

export interface Finding {
  /** Stable within one run, e.g. `TTN-001`. Assigned when findings are ordered. */
  id: string
  source: FindingSource
  /** The rule or template that raised it, our own id (the owned asset). */
  rule: string
  title: string
  severity: Severity
  /** CVSS v3.1 base score and vector; null for findings with no meaningful vector. */
  cvss: { score: number; vector: string } | null
  /** `CWE-79`, or null. */
  cwe: string | null
  /** An OWASP reference, e.g. `A03:2021 Injection` or `WSTG-CONF-01`. */
  owasp: string | null
  /** What it is about: a file:line for code, a URL for recon. */
  asset: string
  description: string
  /** A reproducible command or request (§103.6); never a real secret value. */
  poc: string
  impact: string
  remediation: string
}

const SEVERITY_ORDER: Record<Severity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  info: 4
}

export function compareSeverity(a: Severity, b: Severity): number {
  return SEVERITY_ORDER[a] - SEVERITY_ORDER[b]
}

/** CVSS v3.1 base metrics we need to score a finding from its vector. */
const CVSS_WEIGHTS = {
  AV: { N: 0.85, A: 0.62, L: 0.55, P: 0.2 },
  AC: { L: 0.77, H: 0.44 },
  PR: {
    // Scope-dependent: the second value is used when scope changed.
    N: [0.85, 0.85],
    L: [0.62, 0.68],
    H: [0.27, 0.5]
  },
  UI: { N: 0.85, R: 0.62 },
  CIA: { H: 0.56, L: 0.22, N: 0 }
} as const

function roundUp1(value: number): number {
  // CVSS v3.1 "Roundup": to one decimal, rounding up (avoids float drift).
  return Math.ceil(value * 10) / 10
}

/**
 * The CVSS v3.1 base score for a vector string such as
 * `CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N`. Returns 0 for a vector we
 * can't parse, so a bad template can never crash a scan.
 */
export function cvssScore(vector: string): number {
  const parts = new Map<string, string>()
  for (const token of vector.split('/')) {
    const [key, value] = token.split(':')
    if (key && value) parts.set(key, value)
  }
  const av = CVSS_WEIGHTS.AV[parts.get('AV') as keyof typeof CVSS_WEIGHTS.AV]
  const ac = CVSS_WEIGHTS.AC[parts.get('AC') as keyof typeof CVSS_WEIGHTS.AC]
  const ui = CVSS_WEIGHTS.UI[parts.get('UI') as keyof typeof CVSS_WEIGHTS.UI]
  const scopeChanged = parts.get('S') === 'C'
  const prPair = CVSS_WEIGHTS.PR[parts.get('PR') as keyof typeof CVSS_WEIGHTS.PR]
  const pr = prPair ? prPair[scopeChanged ? 1 : 0] : undefined
  const c = CVSS_WEIGHTS.CIA[parts.get('C') as keyof typeof CVSS_WEIGHTS.CIA]
  const i = CVSS_WEIGHTS.CIA[parts.get('I') as keyof typeof CVSS_WEIGHTS.CIA]
  const a = CVSS_WEIGHTS.CIA[parts.get('A') as keyof typeof CVSS_WEIGHTS.CIA]
  if ([av, ac, ui, pr, c, i, a].some((v) => v === undefined)) return 0

  const iss = 1 - (1 - c!) * (1 - i!) * (1 - a!)
  const impact = scopeChanged ? 7.52 * (iss - 0.029) - 3.25 * Math.pow(iss - 0.02, 15) : 6.42 * iss
  if (impact <= 0) return 0
  const exploitability = 8.22 * av! * ac! * pr! * ui!
  const base = scopeChanged
    ? Math.min(1.08 * (impact + exploitability), 10)
    : Math.min(impact + exploitability, 10)
  return roundUp1(base)
}

/** The severity band a CVSS base score falls in (CVSS v3.1 qualitative). */
export function severityOf(score: number): Severity {
  if (score >= 9.0) return 'critical'
  if (score >= 7.0) return 'high'
  if (score >= 4.0) return 'medium'
  if (score > 0) return 'low'
  return 'info'
}

/** Make a finding, scoring its CVSS from the vector when one is given. */
export function finding(
  input: Omit<Finding, 'id' | 'cvss' | 'severity'> & {
    id?: string
    vector?: string
    severity?: Severity
  }
): Omit<Finding, 'id'> {
  const cvss = input.vector ? { score: cvssScore(input.vector), vector: input.vector } : null
  const severity = input.severity ?? (cvss ? severityOf(cvss.score) : 'info')
  const rest = { ...input }
  delete rest.vector
  delete rest.id
  return { ...rest, cvss, severity }
}

/** Order findings most-severe first, then by CVSS, and number them TTN-001…. */
export function orderAndNumber(findings: Omit<Finding, 'id'>[]): Finding[] {
  return [...findings]
    .sort((a, b) => {
      const bySeverity = compareSeverity(a.severity, b.severity)
      if (bySeverity !== 0) return bySeverity
      return (b.cvss?.score ?? 0) - (a.cvss?.score ?? 0)
    })
    .map((f, i) => ({ ...f, id: `TTN-${String(i + 1).padStart(3, '0')}` }))
}

export function countBySeverity(findings: Finding[]): Record<Severity, number> {
  const counts: Record<Severity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0
  }
  for (const f of findings) counts[f.severity]++
  return counts
}

/** The overall risk level for the executive summary (§103.6): the worst finding. */
export function overallRisk(findings: Finding[]): Severity {
  return findings.reduce<Severity>(
    (worst, f) => (compareSeverity(f.severity, worst) < 0 ? f.severity : worst),
    'info'
  )
}
