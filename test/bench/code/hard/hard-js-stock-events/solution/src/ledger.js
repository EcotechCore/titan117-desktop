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
  const seen = new Set(next.seen)
  const ordered = events
    .map((event, index) => ({ event, index }))
    .sort((a, b) =>
      a.event.at < b.event.at ? -1 : a.event.at > b.event.at ? 1 : a.index - b.index
    )
  for (const { event } of ordered) {
    if (seen.has(event.id)) continue
    seen.add(event.id)
    next.seen.push(event.id)
    const level = next.levels[event.sku] ?? 0
    if (event.type === 'received' || event.type === 'returned') {
      next.levels[event.sku] = level + event.qty
    } else if (event.type === 'adjusted') {
      next.levels[event.sku] = event.qty
    } else if (event.type === 'sold') {
      if (event.qty > level) next.rejected.push({ id: event.id, reason: 'not enough stock' })
      else next.levels[event.sku] = level - event.qty
    } else {
      next.rejected.push({ id: event.id, reason: 'unknown type' })
    }
  }
  return next
}
