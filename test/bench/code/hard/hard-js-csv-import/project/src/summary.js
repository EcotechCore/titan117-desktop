import { parseCsv } from './parse.js'
import { validate } from './validate.js'

// What an imported file of payments holds: how many, their total, who, and the lines left out.
export function summarize(text) {
  const { valid, errors } = validate(parseCsv(text))
  const total = Math.round(valid.reduce((sum, row) => sum + row.amount, 0) * 100) / 100
  return { count: valid.length, total, names: valid.map((row) => row.name), errors }
}
