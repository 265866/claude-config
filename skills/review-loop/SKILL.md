---
name: review-loop
description: Use when Colton says "review loop", or asks to keep reviewing a change until a reviewer approves it.
---

# Review loop

You own the change. A fresh reviewer checks it each round. Fix what holds up, push back with evidence on what does not, and stop when a round finds nothing left to fix. The goal is the smallest change that meets the intent.

## Rounds

- There is no round cap, by Colton's choice, unless he names one. A rerun after a failed or cancelled round counts as a round.
- Round 1 reviews the whole change. Later rounds review what changed since the last round and the items still open.
- One reviewer per round. It must not start subagents or reviewers of its own.
- Hold the scope. Record a finding that widens the change beyond its intent, such as a new feature, an unneeded refactor, or a restructuring that fixes no proven defect, as `declined: scope`. A scope decline never goes to Colton, however long the reviewer contests it, unless it falls in a "Never auto-dismiss" category.
- Classify each finding yourself after checking it, whatever label the reviewer gave. A nit is a preference or style point, not a proven defect. `blocker` is a severity, not a concrete blocker in CLAUDE.md's sense, so it does not stop the loop.
- A light fix changes only comments, formatting, or docs outside the deliverable. Instruction, prompt, and skill files are the deliverable. A light fix alone does not start a round, but a light fix to an `open` blocker or should still waits for the reviewer to confirm it.
- When the same lines have been edited in three rounds, other than light fixes, the fixes are going in circles. Stop editing them, keep the simplest version with no proven defect, and send the item to Colton.
- After every fifth round, post a one-line status in a normal message (the round number, the count of `open` items, and whether that count is falling) and keep going.

## Decision log

Fresh reviewers flip on borderline points. The log keeps settled points settled.

- Keep one log for the whole loop in a file in the OS temp directory, so it survives turn ends and compaction. It is separate from show-me-your-work's TSV log.
- Each entry has an id (D1, D2, ...), the round, `file:line`, the finding, its severity (`blocker`, `should`, or `nit`), a status, and checkable evidence for the status, such as a command and its output, a reproduction, or a cited line.
- The statuses are `open` (including a fix the reviewer has not confirmed), `resolved` (the reviewer confirmed the fix), `declined: <reason>`, `to Colton: decision`, and `to Colton: approval` (with the exact command or access he must grant).
- Send the full log every round. A decided item stays decided unless the reviewer brings evidence the log does not hold. Restating the argument or preferring the other option is not new evidence.
- Check each finding against the log first. One that reverses a decision without new evidence is `declined: reverses D<n>`, and the code stays.
- Weigh evidence, not the reviewer's confidence. A defect claim, yours or the reviewer's, that no check within reach reproduces or ties to a concrete failure or cited source is `declined: unverified`. List it as unverified in the report. It does not hold the loop open.
- Both declines yield to the Never auto-dismiss rule below.

**Goes to Colton**, with both sides in two or three lines each, while the other items keep going:

- A finding in a category that [review-bot-triage](${CLAUDE_SKILL_DIR}/../../references/review-bot-triage.md) lists under "Never auto-dismiss", when you could not prove it or proved it wrong, or when it reverses a decision Colton did not make himself. A finding the reviewer rated `blocker` counts as high-severity there. Attach any disproof.
- A declined item the reviewer still contests after two rounds, when no check within reach settles it. `declined: scope` items and items Colton decided are exempt.
- Fixes going in circles, as Rounds describes.
- A proven blocker or should whose fix needs a product or preference decision that evidence cannot settle (`to Colton: decision`), or access only Colton has or an ask-first action (`to Colton: approval`).

When Colton answers and no review is running, apply his decision the way step 4 applies a fix, with its checks and a checkpoint commit, then continue from step 5. A fix or an approved action makes the item `open` for the reviewer to confirm. A refusal, or a decision against the finding, makes it `declined`.

## 1. Scope

Run `git status --short`. Review only the change's paths. Do not stash, discard, or include unrelated work. When the change is uncommitted, commit it first through clean-code and the commit-agent agent, on a task branch if you are on the default branch, so every round has a fixed range.

The change is base..head. Use the range Colton names. Otherwise run `git fetch origin` and take `git merge-base origin/<PR base branch, else default branch> HEAD` as the base.

Proven defects outside base..head go on an "outside the diff" list for the report. Do not fix them unless one stops the change itself from working.

## 2. Pick the reviewer

- The reviewer runs on the session's model and effort, even when that model wrote the change. If Colton names a model, use it, and in T3 Code find it with `orchestrator_capabilities`. If it is unavailable, report that and stop as Stuck before round 1. Never substitute a different model for one he named.
- In T3 Code, start each round with `delegate_task`, `role: "review"`, `mode: "async"`. Omit `target` so the child inherits this thread's model, or set `target: {providerInstanceId, model}` for a model Colton named. Leave isolation at its shared default. Use a new `clientRequestId` each round, and reuse one only to retry a call whose response was lost. The task prompt is the whole brief, because the child gets no history. Save each round's `taskId` and `childThreadId`. Never continue a review by sending to its `childThreadId`.
- Wait as the T3 Code section of [the execution reference](${CLAUDE_SKILL_DIR}/../../references/execution.md#t3-code) says, doing independent work or ending the turn meanwhile. A review with no result after 30 minutes is stalled, whether it is a T3 task or an Agent.
- Outside T3, or when `delegate_task` is unavailable, use a fresh read-only general-purpose Agent with its `model` field unset, unless Colton named a model. When he named one the Agent cannot run, report that and stop as Stuck.
- Do not edit the scoped files while a review runs. An error, a stall, or a reply without a verdict is not approval. Stop a review that is still running (`task_cancel` in T3, `TaskStop` for an Agent) and confirm it stopped. Then, within any cap Colton named, rerun the round, under a new `clientRequestId` in T3. If a T3 rerun also fails, run the round once with the Agent fallback, unless he named a model the Agent cannot run. If that fails too, or no fallback is possible, stop as Stuck and report the failure.

## 3. Round brief

Fill in this template, with the rubric path resolved to an absolute path. Include the first line only when the round runs through `delegate_task`, and the lines marked "later rounds" only after round 1.

```
You are a delegated T3 task. Do not ask the user anything; return any question in your reply instead.
Review only. Keep the repository read-only, run scratch scripts only as the rubric's Blast Radius section allows, and do not start subagents.
Repo: <absolute path>
Intent: <one paragraph, from the request, the commits, and the PR description>
Change: git diff <base>..<head>
Since last round: git diff <last reviewed commit>..<head>   (later rounds)
Open ids: <ids>   (later rounds)
Rubric: <absolute path of references/review-rubric.md>
Decision log: <full log>
Decided items stay decided. Reopen one only with evidence the log does not already hold.
Judge only lines in base..head. Label findings in other code PRE-EXISTING.
A restructuring suggestion is a finding, not a reason to withhold approval.
Reply with one line per finding:
[blocker|should|nit] <file>:<line> confidence:<high|medium|low> <claim>. Evidence: <evidence>
Mark each open id `resolved` or `still open: <reason>`.   (later rounds)
End with VERDICT: APPROVE when no blocker or should remains in base..head, otherwise VERDICT: CHANGES.
```

## 4. Act on findings

Check each finding against the code before changing anything. Fix every proven defect in base..head, whatever its label, with the smallest change, and run the checks that cover each fix. Decline wrong findings with evidence. Fix a nit only when it is trivial and the round also has a blocker or should to fix. Otherwise list it in the report. Update the log. Commit the round's fixes as one local checkpoint commit, which step 6 squashes. Do not push during the loop.

## 5. Next round

Unless a cap Colton named has ended or the reviewer kept failing, start the next round when a blocker or should is still `open`, or when anything other than a light fix changed after the last reviewed commit.

## 6. Stop and report

- Done means the last round returned `VERDICT: APPROVE`, or only nits, declined, or outside-the-diff findings by your own check. Nothing but light fixes changed after it, no blocker or should is `open`, and no item is `to Colton`.
- Stuck means Done does not hold and step 5 starts no round, for example because a cap Colton named ended, the reviewer kept failing, or only items `to Colton` remain. Reaching a cap is not approval. Name the `open` and `to Colton` ids.
- Have the commit-agent agent squash the loop's fix commits into one. Check that `git rev-parse HEAD^{tree}` is the same before and after the squash, and report both head commits. Push only when the request includes pushing or updating a PR.
- Report the rounds, the reviewer model as the tool reported it, what the loop changed, the diff size before and after, the decision log in short form, the "outside the diff" list, and anything still open.
- The verdict goes in the report to Colton, not in PR text. [Opening a PR](${CLAUDE_SKILL_DIR}/../../playbooks/opening-a-pr.md) keeps verdict lines out of PR prose.
