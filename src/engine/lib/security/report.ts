/**
 * The security self-assessment report (decisions §103.6). Two outputs, as a
 * real firm offers: an Internal Detailed report and an External Summary. The
 * framing is critical: this is the CUSTOMER'S OWN self-assessment produced with
 * Titan117 — never styled to look like a named security firm's signed
 * attestation. The template ships generic, with no external firm, person or
 * customer name anywhere (tested in test/security.test.ts). It also states the
 * honest limit (§103.8): it does not replace a signed, named-firm pen test.
 */
import { countBySeverity, overallRisk, type Finding, type Severity } from './findings'

export interface ReportInput {
  /** What was assessed, in the user's own words (e.g. "my-app repository and http://localhost:3000"). */
  target: string
  /** ISO date; the caller passes it so the report is deterministic and testable. */
  date: string
  findings: Finding[]
  scope: {
    inScope: string[]
    outOfScope: string[]
  }
  inventory: string[]
  /** Tool versions for Report Information (§103.6). */
  tools: string[]
}

const STANDARDS = 'OWASP Top 10 (2021), OWASP WSTG, CWE Top 25, PTES'

const SEVERITY_LABEL: Record<Severity, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  info: 'Informational'
}

const RISK_SENTENCE: Record<Severity, string> = {
  critical:
    'Critical weaknesses were found that should be fixed before the system is exposed further.',
  high: 'High-severity weaknesses were found and should be fixed promptly.',
  medium: 'Medium-severity weaknesses were found and should be scheduled for remediation.',
  low: 'Only low-severity weaknesses were found.',
  info: 'No material weaknesses were found in this assessment.'
}

function cvssCell(f: Finding): string {
  return f.cvss ? `${f.cvss.score.toFixed(1)}` : '\u2014'
}

function summaryTable(counts: Record<Severity, number>): string {
  const order: Severity[] = ['critical', 'high', 'medium', 'low', 'info']
  return [
    '| Severity | Count |',
    '|---|---|',
    ...order.map((s) => `| ${SEVERITY_LABEL[s]} | ${counts[s]} |`)
  ].join('\n')
}

const DISCLAIMER = [
  '> **This is a self-assessment, not a certified penetration test.** It was produced by the system owner using Titan117 on systems the owner controls.',
  '> It does **not** replace a signed penetration test by a named firm, which SOC 2 / ISO auditors and many customers require.',
  '> What it does: lower how often a full pen test is needed, and catch regressions between them.'
].join('\n')

function reportInformation(input: ReportInput): string {
  return [
    '## Report Information',
    '',
    `- **Target:** ${input.target}`,
    `- **Date:** ${input.date}`,
    '- **Assessed by:** the system owner, using Titan117 (self-assessment)',
    `- **Tools:** ${input.tools.join(', ')}`,
    `- **Standards referenced:** ${STANDARDS}`
  ].join('\n')
}

function executiveSummary(input: ReportInput): string {
  const counts = countBySeverity(input.findings)
  const risk = overallRisk(input.findings)
  return [
    '## Executive Summary',
    '',
    `This assessment reviewed ${input.target} against ${STANDARDS}. It covered ${input.scope.inScope.length} area(s) in scope and recorded ${input.findings.length} finding(s).`,
    '',
    `**Overall Risk Level: ${SEVERITY_LABEL[risk]}.** ${RISK_SENTENCE[risk]}`,
    '',
    summaryTable(counts)
  ].join('\n')
}

function keyFindings(input: ReportInput): string {
  if (!input.findings.length) return '## Key Findings Overview\n\nNo findings.'
  const rows = input.findings.map(
    (f) => `| ${f.id} | ${f.title} | ${SEVERITY_LABEL[f.severity]} | ${cvssCell(f)} | ${f.asset} |`
  )
  return [
    '## Key Findings Overview',
    '',
    '| ID | Finding | Severity | CVSS | Target |',
    '|---|---|---|---|---|',
    ...rows
  ].join('\n')
}

function detailedFindings(input: ReportInput): string {
  if (!input.findings.length) return '## Detailed Findings\n\nNo findings.'
  const blocks = input.findings.map((f) =>
    [
      `### ${f.id} \u2014 ${f.title}`,
      '',
      `- **Severity:** ${SEVERITY_LABEL[f.severity]}${f.cvss ? ` (CVSS ${f.cvss.score.toFixed(1)})` : ''}`,
      f.cvss ? `- **CVSS vector:** \`${f.cvss.vector}\`` : '- **CVSS vector:** \u2014',
      `- **Affected asset:** ${f.asset}`,
      `- **References:** ${[f.cwe, f.owasp].filter(Boolean).join(', ') || '\u2014'}`,
      '',
      `**Description.** ${f.description}`,
      '',
      '**Reproduce.**',
      '```sh',
      f.poc,
      '```',
      '',
      `**Impact.** ${f.impact}`,
      '',
      `**Remediation.** ${f.remediation}`
    ].join('\n')
  )
  return ['## Detailed Findings', '', blocks.join('\n\n')].join('\n')
}

function scopeSection(input: ReportInput): string {
  return [
    '## Scope',
    '',
    '**In scope:**',
    ...(input.scope.inScope.length
      ? input.scope.inScope.map((s) => `- ${s}`)
      : ['- (none stated)']),
    '',
    '**Out of scope:**',
    ...(input.scope.outOfScope.length
      ? input.scope.outOfScope.map((s) => `- ${s}`)
      : ['- Active/credentialed testing (Step 2) \u2014 not performed'])
  ].join('\n')
}

function inventorySection(input: ReportInput): string {
  return [
    '## Infrastructure Inventory',
    '',
    ...(input.inventory.length ? input.inventory.map((i) => `- ${i}`) : ['- (no recon output)'])
  ].join('\n')
}

function findingsSummary(input: ReportInput): string {
  if (!input.findings.length) return '## Findings Summary\n\nNo findings.'
  const rows = input.findings.map(
    (f) =>
      `| ${f.id} | ${SEVERITY_LABEL[f.severity]} | ${cvssCell(f)} | ${f.cvss ? `\`${f.cvss.vector}\`` : '\u2014'} |`
  )
  return [
    '## Findings Summary',
    '',
    '| ID | Severity | CVSS | Vector |',
    '|---|---|---|---|',
    ...rows
  ].join('\n')
}

function retestSummary(input: ReportInput): string {
  const rows = input.findings.map((f) => `| ${f.id} | ${f.title} | Open | Not yet retested |`)
  return [
    '## Remediation / Retest Summary',
    '',
    'Each finding\u2019s reproduction can be re-run after a fix to confirm closure.',
    ...(input.findings.length
      ? ['', '| ID | Finding | Status | Verdict |', '|---|---|---|---|', ...rows]
      : ['', 'No findings to retest.'])
  ].join('\n')
}

/** The Internal Detailed report (§103.6): every section, every finding. */
export function internalReport(input: ReportInput): string {
  return [
    '# Security Self-Assessment \u2014 Internal Detailed Report',
    '',
    DISCLAIMER,
    '',
    reportInformation(input),
    '',
    executiveSummary(input),
    '',
    findingsSummary(input),
    '',
    keyFindings(input),
    '',
    scopeSection(input),
    '',
    inventorySection(input),
    '',
    detailedFindings(input),
    '',
    retestSummary(input)
  ].join('\n')
}

/** The External Summary (§103.6): executive view, no reproduction detail. */
export function externalReport(input: ReportInput): string {
  const counts = countBySeverity(input.findings)
  const risk = overallRisk(input.findings)
  return [
    '# Security Self-Assessment \u2014 External Summary',
    '',
    DISCLAIMER,
    '',
    reportInformation(input),
    '',
    '## Executive Summary',
    '',
    `This assessment reviewed ${input.target} against ${STANDARDS}.`,
    '',
    `**Overall Risk Level: ${SEVERITY_LABEL[risk]}.** ${RISK_SENTENCE[risk]}`,
    '',
    summaryTable(counts),
    '',
    keyFindings(input),
    '',
    '## Remediation',
    '',
    'Detailed reproduction steps and fixes are in the internal report, shared only with the system owner.'
  ].join('\n')
}

/** Both outputs at once. */
export function buildReports(input: ReportInput): { internal: string; external: string } {
  return { internal: internalReport(input), external: externalReport(input) }
}
