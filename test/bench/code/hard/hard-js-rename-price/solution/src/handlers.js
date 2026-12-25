import { cartTotal } from './cart.js'
import { priceFor } from './pricing.js'

// What other programs may ask for, by name.
export const handlers = {
  priceFor: (payload) => priceFor(payload.item, payload.customer),
  cartTotal: (payload) => cartTotal(payload.lines, payload.customer)
}
// The old name, for programs that still ask for it.
handlers.calcPrice = handlers.priceFor

export function handle(name, payload) {
  const handler = handlers[name]
  if (!handler) throw new Error('Unknown handler ' + name)
  return handler(payload)
}
