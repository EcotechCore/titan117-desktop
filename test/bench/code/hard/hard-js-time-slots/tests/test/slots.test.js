import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Calendar } from '../src/calendar.js'
import { freeSlots } from '../src/slots.js'

test('free hours around a booking', () => {
  const day = new Calendar('09:00', '12:30')
  day.book('10:00', '10:30')
  assert.deepEqual(freeSlots(day, 60), ['09:00-10:00', '10:30-11:30', '11:30-12:30'])
})
