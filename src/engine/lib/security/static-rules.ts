/**
 * Our own static-analysis rules (decisions §103.4): the owned asset that grows
 * with every finding, not encumbered by anyone's licence. These replace
 * Semgrep/Opengrep (LGPL engine + restricted rules, §4). The structural engine
 * we build on is `ast-grep` (MIT, tree-sitter); until the native binding ships
 * these rules match on source text, scoped by language, which is enough for the
 * dangerous-sink patterns below. See `code-scan.ts` for how they are applied.
 *
 * Each rule carries its own id, CWE and OWASP reference so a finding is tagged
 * the moment it is raised. A rule never stores the matched line's full text in
 * a way that could carry a secret: the finding keeps file:line and the rule.
 */
import type { Severity } from './findings'

export type Lang = 'js' | 'ts' | 'py' | 'go' | 'generic'

export interface StaticRule {
  /** Our own id, e.g. `TS-EVAL`. */
  id: string
  title: string
  /** Which languages (by file extension group) the rule applies to. */
  langs: Lang[]
  /** The pattern to match on a source line. */
  pattern: RegExp
  /** A line that, when it also matches, clears the finding (e.g. a lint-ignore). */
  unless?: RegExp
  severity: Severity
  cwe: string
  owasp: string
  /** A CVSS v3.1 vector, scored at raise time. */
  vector: string
  description: string
  remediation: string
}

const EXT_LANG: Record<string, Lang> = {
  js: 'js',
  jsx: 'js',
  mjs: 'js',
  cjs: 'js',
  ts: 'ts',
  tsx: 'ts',
  mts: 'ts',
  cts: 'ts',
  py: 'py',
  go: 'go'
}

export function langOf(path: string): Lang | null {
  const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase()
  return EXT_LANG[ext] ?? null
}

/**
 * The rule set. Deliberately high-signal: each rule names a dangerous sink that
 * is a real finding far more often than a false positive, the opposite of a
 * noisy linter. Extended per finding (§103.4).
 */
export const STATIC_RULES: StaticRule[] = [
  {
    id: 'JS-EVAL',
    title: 'Use of eval() on a dynamic value',
    langs: ['js', 'ts'],
    pattern: /\beval\s*\(/,
    unless: /\/\/\s*eval-ok|eslint-disable.*no-eval/,
    severity: 'high',
    cwe: 'CWE-95',
    owasp: 'A03:2021 Injection',
    vector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
    description:
      'eval() runs its argument as code. If any part of the argument can be influenced by input, an attacker runs arbitrary code.',
    remediation: 'Remove eval(). Parse data with JSON.parse or dispatch on a fixed set of cases.'
  },
  {
    id: 'JS-FUNCTION-CTOR',
    title: 'Code built with the Function constructor',
    langs: ['js', 'ts'],
    pattern: /\bnew\s+Function\s*\(/,
    severity: 'medium',
    cwe: 'CWE-95',
    owasp: 'A03:2021 Injection',
    vector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:L',
    description:
      'new Function(...) compiles a string into code, the same risk as eval() when the string is not a constant.',
    remediation: 'Replace with a plain function or a lookup table.'
  },
  {
    id: 'JS-CHILD-PROCESS-CONCAT',
    title: 'Shell command built by string concatenation',
    langs: ['js', 'ts'],
    pattern: /\bexec(?:Sync)?\s*\(\s*(?:`[^`]*\$\{|['"][^'"]*['"]\s*\+)/,
    severity: 'high',
    cwe: 'CWE-78',
    owasp: 'A03:2021 Injection',
    vector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
    description:
      'child_process.exec runs a string through the shell. Building it with concatenation or interpolation lets input inject extra commands.',
    remediation:
      'Use execFile/spawn with an argument array, so arguments never reach the shell as text.'
  },
  {
    id: 'JS-REACT-DANGEROUS-HTML',
    title: 'dangerouslySetInnerHTML with a non-constant value',
    langs: ['js', 'ts'],
    pattern: /dangerouslySetInnerHTML\s*=\s*\{\{[^}]*(?:\$\{|\w+\s*(?:\.|\[))/,
    severity: 'medium',
    cwe: 'CWE-79',
    owasp: 'A03:2021 Injection',
    vector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N',
    description:
      'dangerouslySetInnerHTML writes raw HTML into the page. A value derived from input can carry script (stored or reflected XSS).',
    remediation: 'Render text as children, or sanitise the HTML with a vetted sanitiser first.'
  },
  {
    id: 'SQL-CONCAT',
    title: 'SQL query built by string concatenation',
    langs: ['js', 'ts', 'py', 'go'],
    pattern:
      /(?:SELECT|INSERT|UPDATE|DELETE)\b[^;'"`]*(?:['"`]\s*\+\s*\w|\$\{\s*\w|%\s*\(|\.format\s*\()/i,
    severity: 'high',
    cwe: 'CWE-89',
    owasp: 'A03:2021 Injection',
    vector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
    description:
      'A SQL statement built from a string plus a variable lets input change the query (SQL injection).',
    remediation:
      'Use parameterised queries / prepared statements; never concatenate input into SQL.'
  },
  {
    id: 'CRYPTO-WEAK-HASH',
    title: 'Weak hash algorithm (MD5 or SHA-1)',
    langs: ['js', 'ts', 'py', 'go'],
    pattern: /createHash\s*\(\s*['"](?:md5|sha1)['"]|hashlib\.(?:md5|sha1)\b|(?:md5|sha1)\.New\b/i,
    severity: 'medium',
    cwe: 'CWE-327',
    owasp: 'A02:2021 Cryptographic Failures',
    vector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:L/I:L/A:N',
    description:
      'MD5 and SHA-1 are broken for security use (collisions, fast brute force for passwords).',
    remediation:
      'Use SHA-256+ for integrity, and a password hash (bcrypt, scrypt, argon2) for passwords.'
  },
  {
    id: 'PY-YAML-LOAD',
    title: 'yaml.load without a safe loader',
    langs: ['py'],
    pattern: /\byaml\.load\s*\((?![^)]*Safe(?:Loader)?)/,
    severity: 'high',
    cwe: 'CWE-20',
    owasp: 'A08:2021 Software and Data Integrity Failures',
    vector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
    description:
      'yaml.load with the default loader can construct arbitrary Python objects, allowing code execution on untrusted YAML.',
    remediation: 'Use yaml.safe_load.'
  },
  {
    id: 'PY-SUBPROCESS-SHELL',
    title: 'subprocess with shell=True',
    langs: ['py'],
    pattern: /subprocess\.(?:run|call|Popen|check_output)\s*\([^)]*shell\s*=\s*True/,
    severity: 'high',
    cwe: 'CWE-78',
    owasp: 'A03:2021 Injection',
    vector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
    description:
      'shell=True runs the command through the shell, so input in the command string can inject extra commands.',
    remediation: 'Pass a list of arguments and leave shell=False (the default).'
  },
  {
    id: 'GO-SQL-SPRINTF',
    title: 'SQL query built with fmt.Sprintf',
    langs: ['go'],
    pattern: /(?:Query|Exec)(?:Context)?\s*\(\s*(?:[^,]*,\s*)?fmt\.Sprintf\s*\(/,
    severity: 'high',
    cwe: 'CWE-89',
    owasp: 'A03:2021 Injection',
    vector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
    description:
      'A SQL query assembled with fmt.Sprintf lets input change the query (SQL injection).',
    remediation: 'Use placeholders (?, $1) and pass arguments separately to Query/Exec.'
  },
  {
    id: 'TLS-SKIP-VERIFY',
    title: 'TLS certificate verification turned off',
    langs: ['js', 'ts', 'py', 'go'],
    pattern:
      /rejectUnauthorized\s*:\s*false|InsecureSkipVerify\s*:\s*true|verify\s*=\s*False|NODE_TLS_REJECT_UNAUTHORIZED/,
    severity: 'high',
    cwe: 'CWE-295',
    owasp: 'A07:2021 Identification and Authentication Failures',
    vector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:N',
    description:
      'Disabling certificate verification removes protection against man-in-the-middle attacks on TLS connections.',
    remediation:
      'Verify certificates. If a private CA is used, add its root instead of skipping checks.'
  }
]
