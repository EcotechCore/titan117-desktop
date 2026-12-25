import { test } from 'node:test'
import assert from 'node:assert/strict'
import { can } from '../src/access.js'

test('roles that inherit from each other are looked at once', () => {
  const roles = {
    a: { inherits: ['b'], allow: ['x:read'] },
    b: { inherits: ['a'], allow: ['y:read'] }
  }
  assert.equal(can(roles, 'a', 'y:read'), true)
  assert.equal(can(roles, 'b', 'x:read'), true)
  assert.equal(can(roles, 'a', 'z:read'), false)
})
test('a deny two levels up, or in another parent, wins', () => {
  const roles = {
    base: { deny: ['billing:*'] },
    staff: { inherits: ['base'], allow: ['docs:read'] },
    finance: { allow: ['billing:*'] },
    lead: { inherits: ['staff', 'finance'], allow: ['billing:read'] }
  }
  assert.equal(can(roles, 'finance', 'billing:pay'), true)
  assert.equal(can(roles, 'lead', 'billing:read'), false)
  assert.equal(can(roles, 'lead', 'billing:pay'), false)
  assert.equal(can(roles, 'lead', 'docs:read'), true)
})
test('areas, exact actions, and what nobody allowed', () => {
  const roles = { reader: { allow: ['docs:*', 'reports:view'] } }
  assert.equal(can(roles, 'reader', 'docs:read'), true)
  assert.equal(can(roles, 'reader', 'docsets:read'), false)
  assert.equal(can(roles, 'reader', 'reports:view'), true)
  assert.equal(can(roles, 'reader', 'reports:edit'), false)
})
test('an unknown role, or an unknown parent, allows nothing and breaks nothing', () => {
  const roles = { guest: { inherits: ['nobody'], allow: ['docs:read'] } }
  assert.equal(can(roles, 'stranger', 'docs:read'), false)
  assert.equal(can(roles, 'guest', 'docs:read'), true)
  assert.equal(can(roles, 'guest', 'docs:write'), false)
})
