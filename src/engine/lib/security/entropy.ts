/**
 * Our own high-entropy secret rule (decisions §103.4), on top of the named
 * regex rules reused from the add-on checks (§66.5, §35). It catches keys that
 * no named rule knows — a long random token assigned to a variable — by
 * Shannon entropy. The value itself is never kept or returned: a finding is
 * only file, line and the rule name (guardrails §8).
 */

/** Shannon entropy in bits per character of a string. */
export function shannonEntropy(value: string): number {
  if (!value) return 0
  const counts = new Map<string, number>()
  for (const ch of value) counts.set(ch, (counts.get(ch) ?? 0) + 1)
  let bits = 0
  for (const count of counts.values()) {
    const p = count / value.length
    bits -= p * Math.log2(p)
  }
  return bits
}

// A token that looks like it could be a key: long, no spaces, from a key-ish
// alphabet (base64, hex, url-safe). Quoted or after `=`/`:`.
const CANDIDATE = /['"=:]\s*([A-Za-z0-9+/_-]{24,})['"\s]|([A-Za-z0-9+/_-]{32,})/g

// Words that are long but not secrets: data URIs, hashes in lockfiles, obvious
// placeholders. Kept short on purpose; the entropy gate does most of the work.
const IGNORE = /^(?:sha\d+-|data:|https?:|ABCDEF|0{8,}|X{8,}|example|placeholder|your[-_])/i

/** A high-entropy token on this line, or null. Threshold ~4.0 bits/char. */
export function highEntropyToken(line: string, threshold = 4.0): string | null {
  CANDIDATE.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = CANDIDATE.exec(line))) {
    const token = match[1] ?? match[2]
    if (!token || token.length > 200 || IGNORE.test(token)) continue
    // A run of a single repeated class (all digits, all one case) is rarely a key.
    if (/^\d+$/.test(token) || /^[a-z]+$/.test(token) || /^[A-Z]+$/.test(token)) continue
    if (shannonEntropy(token) >= threshold) return token
  }
  return null
}
