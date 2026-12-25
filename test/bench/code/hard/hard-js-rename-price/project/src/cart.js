import { calcPrice } from './pricing.js'

export function cartTotal(lines, customer) {
  const total = lines.reduce((sum, line) => sum + calcPrice(line.item, customer) * line.qty, 0)
  return Math.round(total * 100) / 100
}
