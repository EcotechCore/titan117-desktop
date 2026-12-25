import { test } from 'node:test'
import assert from 'node:assert/strict'
import { can } from '../src/access.js'

test('a deny in an inherited role wins over an allow of the role itself', () => {
  const roles = {
    staff: { allow: ['docs:read'], deny: ['docs:delete'] },
    editor: { inherits: ['staff'], allow: ['docs:*'] }
  }
  assert.equal(can(roles, 'editor', 'docs:write'), true)
  assert.equal(can(roles, 'editor', 'docs:delete'), false)
})
