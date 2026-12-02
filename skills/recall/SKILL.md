---
name: recall
description: "Reconstruct working context from scoped chat history and verify current state. Use for 'catch me up', 'what have I been working on', 'where did I leave off', or requests to recall prior work, catch up on a named thread, summarize recent activity, or resume work whose context is missing. Do not mine history before unrelated tasks or when a supplied state capsule is sufficient."
---

# Recall

Read only the in-scope chats, check them against live git and `gh` state, and return a short capsule of where things stand. Stay on the named topic. An adjacent feature or ticket stays out unless it blocks this one.

Transcripts are JSONL files under the active profile's `projects/<encoded-project>/`, with child agents under `<session-id>/subagents/`. Inspect actual records before choosing message fields.

1. **Respect the request.** Resuming one specific prior chat follows the [Resume](${CLAUDE_SKILL_DIR}/../../playbooks/pause-safely.md#resume) steps in Pause safely. A recent-activity summary stays a summary and starts no work. When the user already supplied the state you need, search only for what is missing.
2. **Lock the scope and state it back.** Pin the window ("recent" defaults to the last 7 days), the topic if named, and the workspace (the active one by default; never read another project's transcripts unless asked). Never quietly turn "all" into "recent N".
3. **Search.** Order candidate chats by real filesystem modification time, never by UUID. Search the topic first, then read the matching chats and their relevant regions. Skip the current chat and subagent, eval, and test noise. For more than one or two chats, split the corpus into independent slices with absolute transcript paths. Each slice returns one block per chat, citing its UUID, with topic, user goal, decisions, open threads, struggles and corrections, and artifacts. Pass findings, not raw transcripts, into synthesis, and account for every slice. When the answer hinges on what an agent actually did (tools run, files read, errors hit), read the full transcript, not a trimmed copy.
4. **Consult shared records only when needed.** Use them when the current state or a surfaced uncertainty needs them, selecting sources as step 4 of [Investigation](${CLAUDE_SKILL_DIR}/../../playbooks/investigation.md) does, nearest evidence first. Naming a feature does not authorize a broad sweep of private sources. Connect only an already-available read-only tool, and report it. Record empty searches and unavailable sources.
5. **Verify against live state.** Check the PRs, branches, and tickets you found with local `git` and read-only `gh`. Do not mutate external records. Honor the [resume marks](${CLAUDE_SKILL_DIR}/../../playbooks/pause-safely.md#resume-marks) in scope, and do not propose work they hold. A withdrawal stated in an in-scope chat counts as a withdrawn mark until a later in-scope or current message re-authorizes it. When a mark predates the window, say that a later re-authorization outside the window was not checked. Report an armed auto-merge or merge-queue entry on withdrawn or blocked work with the mark's command ready, and never act on it.
6. **Write the brief** to the contract below, grouped by thread, through the **edit-prose** skill.

## Output contract

Lead with anything waiting on the user, such as an armed auto-merge on withdrawn work with its command ready. Then give these sections. Deeper detail goes below them or gets cut. When they outgrow a screen, cut detail before threads.

- **Capsule.** At most 5 bullets on what this work is and where it stands.
- **Threads.** One line each, with exactly one status tag: `[merged #N]`, `[open PR #N]`, `[in flight <branch>]`, `[verified, uncommitted]`, `[unreviewed, uncommitted]`, `[withdrawn, uncommitted]`, `[reverted #N]`, `[planned, not started]`, or `[unknown, <missing evidence>]`. When more than one tag fits, pick by this order:
  1. A PR tag (`[merged #N]`, `[open PR #N]`, `[reverted #N]`) wins, using the current state (`[reverted #N]` over `[merged #N]`, `[open PR #N]` over `[in flight <branch>]`). The line names any withdrawn or unreviewed files, half-done operation, and armed auto-merge or merge-queue entry on withdrawn work.
  2. Otherwise `[withdrawn, uncommitted]` wins, including for a half-done operation, while the withdrawn files or operation remain and no later message re-authorizes them.
  3. Otherwise `[unreviewed, uncommitted]` wins over `[verified, uncommitted]` and `[in flight <branch>]` while the unreviewed files stay uncommitted.
  4. Withdrawn work with no PR, no withdrawn files, and no half-done operation keeps the tag its other evidence supports, and the line names it withdrawn.

  Name blocked-by-withdrawal work with its withdrawn dependency. Derive the tag from evidence. Unavailable live state cannot back a completion claim.
- **Problems.** At most 5 recurring ones, including symptoms users keep reporting and any fix that shipped and was reverted, so the next attempt starts where the last one failed.
- **Next move.** The single most useful next action, concrete.

Cite chat findings by UUID and shared-record findings by their source (PR number, ticket ID, chat permalink, error-tracker issue). Sanitize private context before any public output.
