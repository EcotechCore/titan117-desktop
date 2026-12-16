# Browser profiles: hooks for the later pass

Track C owns `src/engine/lib/browser.ts` and `browser-profiles.ts`. These six files were not edited. The split already works without them: a task's agent is read from `titan117.db`, and a recording saved in the next few seconds is stamped with the profile that was just recording. The pass that wires the tracks should still do the following.

- **engine.ts.** Pass `agentForTask` into `createBrowserHost` from the task row, instead of the host opening the database itself. `stopRecording` should pass `profile` from `stopRecording()` into `checkRecording` (the store already stamps it when the save follows the stop at once). Before a wipe, call `browser.closeProfile(id)` so the folder is not locked. `missingLogins` should use the recording's profile, not only the default.
- **api.ts.** `GET /v1/browser-profiles` and `POST /v1/browser-profiles/:id/wipe`, after `closeProfile`. `startRecording` should take a profile id and pass it through, so a recording made on the Automations screen is not always Titan's default. Accept a `browser` field on agent create and update.
- **protocol.ts.** Optional `browser` on `AgentDef` (`own` or a name such as `client sites`), so the Agents form can set it. Until then the choice is the `browser:` line in the agent file.
- **permissions.ts.** `login(site)` should pass the task's profile into `logins.get`. A replay already looks up the recording's profile, because the browser runs that fill inside `runWithLoginProfile`.
- **runtime.ts.** When a task's first call is `recording_run`, bind that recording's profile before any other browser tool. A task that already opened a page cannot switch; the replay then refuses.
- **team.ts.** Nothing to call. A new agent is `own` because the agent store writes `browser: own`. A shared agent keeps its `browser:` line: import parses the file and the store writes that line back.
