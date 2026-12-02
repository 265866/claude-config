---
name: show-me-your-work
description: "Keep a reviewable decision trail for long-running or unattended work: a TSV log with one row per decision (what, why, evidence, result). Local by default; commit it when a reviewer needs the trail to trust the result. Use for /show-me-your-work, autonomous or multi-phase runs, or work a human reviews after stepping away."
---

# Show me your work

Keep one canonical log, a single TSV file with one row per decision. Cells stay single-line. Evidence is a pointer, not prose.

## The format

Copy `references/decision-log-template.tsv` (the header row) to start a clean log. Columns:

- **ts.** ISO8601 timestamp.
- **phase.** The phase or workstream.
- **decision.** What was chosen or done, one line.
- **why.** The reason in plain words. Name a principle that drove it plainly, not as a jargon tag.
- **evidence.** A link or path that proves it, such as a commit SHA, PR number, `file:line`, or an artifact, trace, or screenshot path. Never a paragraph.
- **result.** The outcome or predicate state, such as `tests green`, `reverted`, `pixel-diff 0`, `INCONCLUSIVE`, or `open`.

Write rows the way you'd tell a teammate what you did, in plain words a reviewer reads at a glance. The **edit-prose** skill applies to log text too.

```
ts	phase	decision	why	evidence	result
2026-05-24T09:02:00Z	frame	counted the work first, about 100 components and roughly 75 hours	wanted to know the size before starting a long run	commit 3a9f1c2	found 5 things to sort out before starting
2026-05-24T09:40:00Z	harness	took screenshots of the old version before changing anything	so we can compare old against new and catch any visual change	scripts/snapshot.sh, baseline/	saved 120 reference screenshots
2026-05-24T11:15:00Z	widget	moved the widget styles over without changing how it looks	keep the change small and the result identical	commit 7c21e0a, pixel-diff 0	looks identical, tests pass
2026-05-24T12:30:00Z	widget	threw out a helper's work because its screenshots were blank	checked the real files instead of trusting its summary	screenshots/widget-blank.png	reverted, tightened the instructions for next time
```

## Logging a row

Every writer uses the helper, which stamps `ts` and serializes appends. Resolve `${CLAUDE_SKILL_DIR}/../../tools/workflow/decision-log.ts` to an absolute path and run `bun <absolute-script> <logfile> <phase> <decision> <why> <evidence> <result>`. If its file guard remains after an interruption, confirm no writer still uses that log before proposing removal of the exact guard directory it reports. A busy guard is not permission to bypass the helper.

Log decision points and checkpoints, not every action: a fork chosen, a unit completed with its verification result, a pivot or revert with its trigger, a blocker surfaced, a gate fixed. Loop runs get one row per iteration. Skip the trivial and self-evident.

A run is one agent conversation, including its later turns. A pickup, a replacement agent, or a new chat starts a new run. Before a run's first row in a log that already has rows, and again whenever another run's `start` row appeared after your last row, write a row with phase `start`. Read the log's last rows first to check. The `start` row names the `ts` range of the earlier rows this run did not write, and its evidence names this run, such as its agent id. Use phase `start` for nothing else.

## Where it lives

By default the log is a working artifact. Keep it at `decisions.tsv` in the work dir, or `.audit/<task-slug>.tsv` when several efforts run at once. Inside a repository, add its path relative to the worktree root, with a leading `/`, to the file `git rev-parse --git-path info/exclude` prints. That file is shared by every worktree, and the entry keeps any commit, including a commit-agent run or a pause checkpoint, from picking up the log.

Commit the log only when the work is ambitious enough that a reviewer needs the trail to trust the result. Keep the exclude line, and have the commit-agent stage the log with `git add -f -- <path>`.

## Rules

- Append-only. A wrong call gets a new row that supersedes it. Never edit or delete a row.
- Prefer evidence produced by committed scripts over hand-made one-offs ([Encode Lessons in Structure](${CLAUDE_SKILL_DIR}/../../references/principles/encode-lessons-in-structure.md)).

## Audit the log against the transcript

At the end of the run, before handing back, check that the log told the truth. Use the current conversation and captured tool output, or this session's stored transcript when needed. If the transcript is unavailable, say so and audit against the active session.

Walk only this run's rows. Each stretch starts at this run's `start` row, or the first row if this run created the log, and ends just before another run's next `start` row.

- Every row maps to a real decision or action.
- Each row's evidence resolves and shows what the row claims.
- A fork, pivot, or abandoned approach that shaped the work but isn't logged is a gap. Add it.

Fix a wrong or invented row, or a bad pointer, with a superseding row that records what actually happened. If this run's work shows that another run's row is wrong, supersede it the same way.

## Independent review of the trail

Before handing back, assign a fresh-context read-only reviewer with resolved evidence paths and the same run boundary. Self-review is not a substitute. The reviewer reads the trail and this run's tool calls and results, then flags what the user should pay attention to. It scans for unsupported or risky work and does not redo the implementation.

- Decisions logged with weak or absent evidence.
- Verification steps skipped or claimed without proof in the transcript.
- Choices that look risky in hindsight (premature, scope-creeping, papering over a symptom).
- Gaps the user would otherwise miss on a casual skim.

Every reply for a run that produced a trail ends with an "Attention" section. Identify the independent reviewer and its scope, then list each flag pointing to specific rows or moments. "No flags" is a valid value, but a missing review stays open rather than "No flags". Do not claim a different model family when the reviewer inherited the same model.

## Reviewing the trail

Read top to bottom, follow the evidence pointers, and spot-check. GitHub renders a committed TSV as a table. `column -s$'\t' -t decisions.tsv` renders it in a terminal.
