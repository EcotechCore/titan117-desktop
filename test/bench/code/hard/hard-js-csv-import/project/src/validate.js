// The rows that can be counted, and what is wrong with the others.
export function validate(parsed) {
  const valid = []
  const errors = []
  for (const row of parsed.rows) {
    const name = row.cells[0]
    const amount = Number(row.cells[1])
    if (!name) errors.push({ line: row.line, reason: 'no name' })
    else valid.push({ name, amount })
  }
  return { valid, errors }
}
