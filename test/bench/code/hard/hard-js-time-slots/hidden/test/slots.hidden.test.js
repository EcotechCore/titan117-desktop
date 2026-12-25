import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Calendar } from '../src/calendar.js'
import { freeSlots } from '../src/slots.js'
import { toMinutes, toText } from '../src/time.js'

test('times become minutes and back', () => {
  assert.equal(toMinutes('00:05'), 5)
  assert.equal(toMinutes('13:45'), 825)
  assert.equal(toText(825), '13:45')
})
test('the slot that ends at closing time is offered', () => {
  const day = new Calendar('09:00', '11:00')
  assert.deepEqual(freeSlots(day, 60), ['09:00-10:00', '10:00-11:00'])
})
test('a slot may start when a booking ends and end when the next starts', () => {
  const day = new Calendar('08:00', '10:00')
  day.book('08:00', '08:30')
  day.book('09:00', '09:15')
  assert.deepEqual(freeSlots(day, 30), ['08:30-09:00', '09:15-09:45'])
})
test('a booking still has to end after it starts', () => {
  const day = new Calendar('09:00', '17:00')
  assert.throws(() => day.book('10:00', '10:00'), /must end after/)
  assert.throws(() => day.book('10:05', '9:55'), /must end after/)
})
