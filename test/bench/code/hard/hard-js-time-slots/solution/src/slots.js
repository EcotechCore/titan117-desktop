import { toText } from './time.js'

// The free slots of one length (in minutes) in a calendar, as "HH:MM-HH:MM".
export function freeSlots(calendar, length) {
  const slots = []
  const taken = calendar.sorted()
  let start = calendar.opens
  while (start + length <= calendar.closes) {
    const end = start + length
    const clash = taken.find((b) => b.from < end && start < b.to)
    if (clash) {
      start = clash.to
      continue
    }
    slots.push(toText(start) + '-' + toText(end))
    start = end
  }
  return slots
}
