/** One task of the coding benchmark (decisions §109, batch 7). */
export interface BenchTask {
  id: string
  language: 'javascript' | 'python'
  kind: 'bug' | 'feature' | 'refactor' | 'multi-file'
  /** One of the harder set (`tasks-hard.ts`): more than one cause, rule or file to get right. */
  hard?: boolean
  /** What the user asks, as they would write it. */
  request: string
  /** The project as the agent finds it (the tests come on top). */
  files: Record<string, string>
  /** The tests the agent can see and run. They fail at the start, and must not be changed. */
  tests: Record<string, string>
  /** More tests, added only when the result is judged, so a fix can't be written to the examples. */
  hidden?: Record<string, string>
  /** A fix that passes: proof that the task can be done and that the checker is right. */
  solution: Record<string, string>
}
