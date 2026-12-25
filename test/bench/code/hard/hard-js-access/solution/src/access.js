// Who may do what. roles is { name: { inherits: [names], allow: [patterns], deny: [patterns] } };
// a pattern is an action ("docs:read") or a whole area ("docs:*").
function matches(pattern, action) {
  if (pattern === action) return true
  if (pattern.endsWith(':*')) return action.startsWith(pattern.slice(0, -1))
  return false
}

// The role and every role it inherits from, each once.
function lineOf(roles, roleName) {
  const seen = new Set()
  const walk = (name) => {
    if (seen.has(name) || !roles[name]) return
    seen.add(name)
    for (const parent of roles[name].inherits ?? []) walk(parent)
  }
  walk(roleName)
  return [...seen].map((name) => roles[name])
}

export function can(roles, roleName, action) {
  const line = lineOf(roles, roleName)
  const hit = (list) => (list ?? []).some((pattern) => matches(pattern, action))
  if (line.some((role) => hit(role.deny))) return false
  return line.some((role) => hit(role.allow))
}
