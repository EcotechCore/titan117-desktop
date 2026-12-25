// What one item costs a customer: the list price, less their discount, never under cost.
export function calcPrice(item, customer) {
  const discount = customer?.discount ?? 0
  const price = item.price * (1 - discount)
  return Math.max(item.cost ?? 0, Math.round(price * 100) / 100)
}
