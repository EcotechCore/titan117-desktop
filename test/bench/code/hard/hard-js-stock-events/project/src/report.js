// The products at or under a level, by name.
export function lowStock(state, threshold) {
  return Object.entries(state.levels)
    .filter(([, qty]) => qty <= threshold)
    .map(([sku]) => sku)
    .sort()
}
