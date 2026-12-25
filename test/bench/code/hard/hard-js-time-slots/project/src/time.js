// Times of day as "HH:MM" text and as minutes since midnight.
export function toMinutes(text) {
  const [h, m] = text.split(':').map(parseInt)
  return h * 60 + m
}

export function toText(minutes) {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0')
}
