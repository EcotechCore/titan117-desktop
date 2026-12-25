import { calcPrice } from './pricing.js'

// A quote's lines as text, one per line: "2 x Honey: 17.00".
export function quoteLines(lines, customer) {
  return lines.map((line) => {
    const each = calcPrice(line.item, customer)
    return line.qty + ' x ' + line.item.name + ': ' + (each * line.qty).toFixed(2)
  })
}
