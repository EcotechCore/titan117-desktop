// Who may do what. roles is { name: { inherits: [names], allow: [patterns], deny: [patterns] } };
// a pattern is an action ("docs:read") or a whole area ("docs:*").
function matches(pattern, action) {
  if (pattern === action) return true
  if (pattern.endsWith(':*')) return action.startsWith(pattern.slice(0, -1))
  return false
}

export function can(roles, roleName, action) {
  const role = roles[roleName]
  if (!role) return false
  if ((role.deny ?? []).some((pattern) => matches(pattern, action))) return false
  if ((role.allow ?? []).some((pattern) => matches(pattern, action))) return true
  return (role.inherits ?? []).some((parent) => can(roles, parent, action))
}
