import { toMinutes } from './time.js'

// One day of a room: when it opens and closes, and what is booked.
export class Calendar {
  constructor(opens, closes) {
    this.opens = toMinutes(opens)
    this.closes = toMinutes(closes)
    this.bookings = []
  }

  book(from, to) {
    const booking = { from: toMinutes(from), to: toMinutes(to) }
    if (booking.to <= booking.from) throw new Error('A booking must end after it starts')
    this.bookings.push(booking)
    return booking
  }

  sorted() {
    return [...this.bookings].sort((a, b) => a.from - b.from)
  }
}
