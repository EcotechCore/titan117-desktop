/**
 * Step 1 code scan (decisions §103.1): dependency vulnerabilities, leaked
 * secrets and static code findings, on the user's own repository, all on the
 * laptop. Dependencies reuse OSV's public API (§66.5) and secrets reuse the
 * add-on rules (§35, §66.5); the static rules are our own (§103.4). Only
 * package name@version ever leaves for the OSV query; nothing else does.
 */
import { npmPackages, scanDependencies, scanSecrets, type SecretFinding } from '../addons/checks'
import type { SourceFetch } from '../addons/source'
import { finding, type Finding } from './findings'
import { highEntropyToken } from './entropy'
import { langOf, STATIC_RULES } from './static-rules'

/** The slice of file access the scan needs (satisfied by the engine's FileAccess). */
export interface ScanReader {
  list(path: string): Promise<{ name: string; kind: 'file' | 'folder'; sizeBytes: number }[]>
  readBytes(path: string, maxBytes?: number): Promise<Buffer>
}

const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'out',
  '.next',
  'coverage',
  'vendor',
  '__pycache__',
  '.venv'
])
const MAX_FILES = 4000
const MAX_FILE_BYTES = 1024 * 1024
const MAX_TOTAL_BYTES = 64 * 1024 * 1024

/**
 * Read a repository into a path→bytes map, skipping dependency, build and
 * credential folders. Paths are relative to `folder` with forward slashes, the
 * shape the add-on checks expect.
 */
export async function collectRepo(
  reader: ScanReader,
  folder: string
): Promise<Map<string, Uint8Array>> {
  const files = new Map<string, Uint8Array>()
  let total = 0
  // The root listing propagates (an outside or missing folder must be refused);
  // listings below the root are tolerant, so one unreadable subfolder never
  // stops the scan.
  const walk = async (dir: string, prefix: string, tolerant = true): Promise<void> => {
    if (files.size >= MAX_FILES || total >= MAX_TOTAL_BYTES) return
    let entries: Awaited<ReturnType<ScanReader['list']>>
    try {
      entries = await reader.list(dir)
    } catch (error) {
      if (!tolerant) throw error
      return
    }
    for (const entry of entries) {
      if (files.size >= MAX_FILES || total >= MAX_TOTAL_BYTES) return
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name
      const full = `${dir}/${entry.name}`
      if (entry.kind === 'folder') {
        if (SKIP_DIRS.has(entry.name)) continue
        await walk(full, rel)
        continue
      }
      if (entry.sizeBytes > MAX_FILE_BYTES) continue
      try {
        const data = await reader.readBytes(full, MAX_FILE_BYTES)
        files.set(rel, data)
        total += data.byteLength
      } catch {
        // Unreadable (binary too large, permission): skipped.
      }
    }
  }
  await walk(folder, '', false)
  return files
}

function secretToFinding(s: SecretFinding, rule: string): Omit<Finding, 'id'> {
  return finding({
    source: 'secrets',
    rule: `SECRET-${rule.toUpperCase().replace(/[^A-Z0-9]+/g, '-')}`,
    title: `${s.rule} committed to the repository`,
    severity: 'critical',
    vector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
    cwe: 'CWE-798',
    owasp: 'A07:2021 Identification and Authentication Failures',
    asset: `${s.file}:${s.line}`,
    description: `A ${s.rule.toLowerCase()} was found in the source. Anyone with read access to the repository or its history has the credential.`,
    poc: `grep -nE "<secret pattern>" ${s.file}  # line ${s.line}; value withheld`,
    impact:
      'The credential can be used directly. Secrets in git history stay exposed even after the file is changed.',
    remediation:
      'Revoke and rotate the credential now, move it to an environment variable or secret store, and purge it from git history.'
  })
}

/** Static-rule findings over the collected files. */
export function scanStatic(files: Map<string, Uint8Array>): Omit<Finding, 'id'>[] {
  const out: Omit<Finding, 'id'>[] = []
  for (const [path, data] of files) {
    const lang = langOf(path)
    if (!lang) continue
    if (data.byteLength > MAX_FILE_BYTES) continue
    if (data.subarray(0, 8000).includes(0)) continue
    const text = new TextDecoder().decode(data)
    const lines = text.split(/\r?\n/)
    for (const rule of STATIC_RULES) {
      if (!rule.langs.includes(lang)) continue
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i]
        if (!rule.pattern.test(line)) continue
        if (rule.unless?.test(line)) continue
        out.push(
          finding({
            source: 'static',
            rule: rule.id,
            title: rule.title,
            vector: rule.vector,
            cwe: rule.cwe,
            owasp: rule.owasp,
            asset: `${path}:${i + 1}`,
            description: rule.description,
            poc: `Open ${path} at line ${i + 1} and review the flagged call.`,
            impact: rule.description,
            remediation: rule.remediation
          })
        )
        break // one finding per rule per file keeps the report readable
      }
    }
  }
  return out
}

/** Our own high-entropy secret rule, on top of the named rules. */
export function scanEntropySecrets(files: Map<string, Uint8Array>): Omit<Finding, 'id'>[] {
  const out: Omit<Finding, 'id'>[] = []
  for (const [path, data] of files) {
    if (data.byteLength > MAX_FILE_BYTES || out.length >= 50) continue
    if (/\.(lock|lockb)$|package-lock\.json$|pnpm-lock\.yaml$|yarn\.lock$/.test(path)) continue
    if (data.subarray(0, 8000).includes(0)) continue
    const lines = new TextDecoder().decode(data).split(/\r?\n/)
    for (let i = 0; i < lines.length; i++) {
      if (highEntropyToken(lines[i])) {
        out.push(
          secretToFinding({ file: path, line: i + 1, rule: 'High-entropy string' }, 'entropy')
        )
        break
      }
    }
  }
  return out
}

export interface CodeScanResult {
  findings: Omit<Finding, 'id'>[]
  /** For the report's scope: what was looked at. */
  scope: { files: number; dependenciesChecked: number; dependencyScanError: string | null }
}

/**
 * The full Step 1 code scan: dependencies (OSV), named + entropy secrets, and
 * our own static rules. `fetch` goes through the task's network policy.
 */
export async function scanCode(
  files: Map<string, Uint8Array>,
  fetch: SourceFetch
): Promise<CodeScanResult> {
  const findings: Omit<Finding, 'id'>[] = []

  // Dependencies — reuse §66.5. Only name@version leaves the laptop.
  const { packages } = npmPackages(files)
  const dep = packages.length
    ? await scanDependencies(packages, fetch)
    : { vulnerable: [], error: null }
  for (const v of dep.vulnerable) {
    findings.push(
      finding({
        source: 'dependencies',
        rule: 'OSV',
        title: `Vulnerable dependency: ${v.name}@${v.version}`,
        severity: 'high',
        cwe: 'CWE-1104',
        owasp: 'A06:2021 Vulnerable and Outdated Components',
        asset: `${v.name}@${v.version}`,
        description: `OSV reports known vulnerabilities for ${v.name}@${v.version}: ${v.ids.join(', ')}.`,
        poc: `osv-scanner --package ${v.name}@${v.version}  # advisories: ${v.ids.join(', ')}`,
        impact:
          'A known-vulnerable dependency can be exploited through the paths the advisory describes.',
        remediation: `Upgrade ${v.name} to a fixed version (see ${v.ids[0] ?? 'the advisory'}).`
      })
    )
  }

  // Secrets — reuse the add-on named rules, add our own entropy rule. A named
  // rule wins over the entropy rule on the same file:line, so no duplicates.
  const secretAssets = new Set<string>()
  for (const s of scanSecrets(files)) {
    secretAssets.add(`${s.file}:${s.line}`)
    findings.push(secretToFinding(s, s.rule))
  }
  for (const f of scanEntropySecrets(files)) if (!secretAssets.has(f.asset)) findings.push(f)

  // Static — our own rules.
  findings.push(...scanStatic(files))

  return {
    findings,
    scope: {
      files: files.size,
      dependenciesChecked: packages.length,
      dependencyScanError: dep.error
    }
  }
}
