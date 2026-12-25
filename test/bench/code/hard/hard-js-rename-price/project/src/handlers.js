import { cartTotal } from './cart.js'
import { calcPrice } from './pricing.js'

// What other programs may ask for, by name.
export const handlers = {
  calcPrice: (payload) => calcPrice(payload.item, payload.customer),
  cartTotal: (payload) => cartTotal(payload.lines, payload.customer)
}

export function handle(name, payload) {
  const handler = handlers[name]
  if (!handler) throw new Error('Unknown handler ' + name)
  return handler(payload)
}
