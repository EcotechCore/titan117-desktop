// Stock kept as a list of events. A state is
// { levels: { sku: quantity }, seen: [event ids], rejected: [{ id, reason }] }.
export function emptyState() {
  return { levels: {}, seen: [], rejected: [] }
}

export function applyEvents(state, events) {
  const next = {
    levels: { ...state.levels },
    seen: [...state.seen],
    rejected: [...state.rejected]
  }
  for (const event of events) {
    const level = next.levels[event.sku] ?? 0
    if (event.type === 'received') next.levels[event.sku] = level + event.qty
    if (event.type === 'sold') next.levels[event.sku] = level - event.qty
  }
  return next
}
