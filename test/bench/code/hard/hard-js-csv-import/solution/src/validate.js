// The rows that can be counted, and what is wrong with the others.
export function validate(parsed) {
  const nameAt = parsed.headers.indexOf('name')
  const amountAt = parsed.headers.indexOf('amount')
  const valid = []
  const errors = []
  for (const row of parsed.rows) {
    const name = (row.cells[nameAt] ?? '').trim()
    const raw = (row.cells[amountAt] ?? '').trim().replace(',', '.')
    const amount = Number(raw)
    if (!name) errors.push({ line: row.line, reason: 'no name' })
    else if (raw === '' || !Number.isFinite(amount)) {
      errors.push({ line: row.line, reason: 'bad amount' })
    } else valid.push({ name, amount })
  }
  return { valid, errors }
}
