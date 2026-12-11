---
name: review-loop
description: Use when Colton says "review loop", or asks to keep reviewing a change until a reviewer approves it.
---

# Review loop

You own the change. A fresh reviewer checks it each round. Fix what holds up, push back with evidence on what does not, and stop when a round finds nothing left to fix. The goal is the smallest change that meets the intent.

The main failure is a loop that feeds itself: each fix adds new code, the next round finds a defect in that code, and the change grows round after round while the original code has been fine since round 1. The rules on materiality, fix shape, nits, and fix-on-fix chains below exist to stop it.

## Rounds

- There is no round cap, by Colton's choice, unless he names one. A rerun after a failed or cancelled round counts as a round.
- Round 1 reviews the whole change. Later rounds review what changed since the last round and the items still open.
- One reviewer per round. It must not start subagents or reviewers of its own. When the change is too large for one reviewer to read in full, round 1 may split it by area across up to three reviewers, sharing one decision log. Give each its own brief with an `Area:` line and its own `clientRequestId`, and rerun only a reviewer that fails. Later rounds use one reviewer.
- Hold the scope. Record a finding that widens the change beyond its intent, such as a new feature, an unneeded refactor, or a restructuring that fixes no proven defect, as `declined: scope`. A scope decline never goes to Colton, however long the reviewer contests it, unless it falls in a "Never auto-dismiss" category.
- Classify each finding yourself after checking it, whatever label the reviewer gave. A `blocker` is a material failure that breaks what the change is for, loses data, or opens a security hole. A `should` is any other material defect. A nit is a preference or style point, or a defect too small to matter. `blocker` is a severity, not a concrete blocker in CLAUDE.md's sense, so it does not stop the loop.
- A finding is material only when it shows a failure that the change's real users, inputs, platforms, or deployment would hit. A reproduction that needs a contrived input, an attacker or race outside the threat model, or a target the project does not ship shows a real defect that is still not material. Record it as `declined: not material` and list it in the report. When the change is a checker, validator, linter, or security hardening, write its threat model into the log and the round-1 brief (who or what it must catch, and what is out of scope), so the reviewer can contest it and bypasses outside it are not material.
- A light fix changes only comments, formatting, or docs outside the deliverable. Instruction, prompt, and skill files are the deliverable. A light fix alone does not start a round, but a light fix to an `open` blocker or should still waits for the reviewer to confirm it.
- A finding in code that an earlier round's fix added is a fix-on-fix. Log it with `from D<n>`, naming the item whose fix added that code. Do not answer a fix-on-fix with more code. First remove or shrink the fix that caused it. If D<n> was not material, revert its fix and mark D<n> `declined: not material`. Otherwise replace the fix with the simplest version that has no material defect, no larger than the fix it replaces unless Colton agrees.
- When a chain reaches its second fix-on-fix (D<n>, then D<m> from D<n>, then D<k> from D<m>), or the same function or section has been reworked in three rounds other than by light fixes, the fixes are going in circles. Stop editing that area, keep the simplest version with no material defect, and send the chain to Colton.
- After every fifth round, post a one-line status in a normal message (the round number, the count of `open` items, and whether that count is falling) and keep going.

## Decision log

Fresh reviewers flip on borderline points. The log keeps settled points settled.

- Keep one log for the whole loop in a file in the OS temp directory, so it survives turn ends and compaction. It is separate from show-me-your-work's TSV log.
- Each entry has an id (D1, D2, ...), the round, `file:line`, the finding, its severity (`blocker`, `should`, or `nit`), a status, and checkable evidence for the status, such as a command and its output, a reproduction, or a cited line.
- The statuses are `open` (including a fix the reviewer has not confirmed), `resolved` (the reviewer confirmed the fix), `nit: batch` (waiting for step 6's nit batch), `declined: <reason>`, `to Colton: decision`, and `to Colton: approval` (with the exact command or access he must grant).
- Send the full log every round. A decided item stays decided unless the reviewer brings evidence the log does not hold. Restating the argument or preferring the other option is not new evidence.
- Check each finding against the log first. One that reverses a decision without new evidence is `declined: reverses D<n>`, and the code stays.
- Weigh evidence, not the reviewer's confidence. A defect claim, yours or the reviewer's, that no check within reach reproduces or ties to a concrete failure or cited source is `declined: unverified`. List it as unverified in the report. It does not hold the loop open.
- These declines, and `declined: not material`, yield to the Never auto-dismiss rule below.

**Goes to Colton**, with both sides in two or three lines each, while the other items keep going:

- A finding in a category that [review-bot-triage](${CLAUDE_SKILL_DIR}/../../references/review-bot-triage.md) lists under "Never auto-dismiss", when you could not prove it, proved it wrong, or judged it not material, or when it reverses a decision Colton did not make himself. A finding the reviewer rated `blocker` counts as high-severity there. Attach any disproof.
- A declined item the reviewer still contests after two rounds, when no check within reach settles it. `declined: scope` items and items Colton decided are exempt.
- Fixes going in circles, or loop fixes outgrowing the change, as Rounds and step 4 describe.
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
Rate blocker or should only a failure the change's real users, inputs, or deployment would hit, and name that trigger in the evidence. A contrived input, a hypothetical attacker, or hardening the intent did not ask for is a nit.
In later rounds, check that each fix resolves its item without a new failure a real user would hit. Do not re-audit the fix code for new edge cases.
A suggested fix is a hint, not a specification. Prefer fixes that delete or shrink code.
End with VERDICT: APPROVE when no blocker or should remains in base..head, otherwise VERDICT: CHANGES.
```

## 4. Act on findings

Check each finding against the code before changing anything. Fix every material blocker or should in base..head with the smallest correction to the existing code, and run the checks that cover each fix. A fix that adds a new mechanism (a helper, type, module, retry, timer, cache, fallback, parser, or test harness) needs a material defect that no local edit can fix. Decline wrong findings with evidence.

Do not fix nits during the rounds, unless the fix is a light fix. Mark them `nit: batch` for step 6. Inside the loop this overrides CLAUDE.md's rule to fix every proven defect whatever its label.

Before round 1, record N, the insertions plus deletions that `git diff --shortstat <base>..<head>` reports, and the round-1 head. When `git diff --shortstat <round-1 head>..HEAD` reports more insertions than N/2 or 100, whichever is larger, stop adding code. From then on only material blockers get fixed. Send the remaining shoulds to Colton with the size before and now.

Update the log. Commit the round's fixes as one local checkpoint commit, which step 6 squashes. Do not push during the loop.

## 5. Next round

Unless a cap Colton named has ended or the reviewer kept failing, start the next round when a blocker or should is still `open`, or when anything other than a light fix changed after the last reviewed commit. The nit batch in step 6 never starts a round.

## 6. Stop and report

- Done means the last round returned `VERDICT: APPROVE`, or only nits, declined, or outside-the-diff findings by your own check. Nothing but light fixes and the nit batch changed after it, no blocker or should is `open`, and no item is `to Colton`.
- Nit batch. When Done otherwise holds, fix the `nit: batch` items in one batch. It runs once per loop. Include only nits a local edit fixes; a nit that needs a new mechanism, and any `declined: not material` item, stays listed in the report. Commit the batch, then run one final review whose brief asks only whether the batch broke anything a real user would hit. That review cannot open new items or start another round. Revert any nit fix it shows is broken, rather than patching it, and list that nit in the report. Anything else it reports goes on the report's still-open list.
- Stuck means Done does not hold and step 5 starts no round, for example because a cap Colton named ended, the reviewer kept failing, or only items `to Colton` remain. Reaching a cap is not approval. Name the `open` and `to Colton` ids.
- Have the commit-agent agent squash the loop's fix commits into one. Check that `git rev-parse HEAD^{tree}` is the same before and after the squash, and report both head commits. Push only when the request includes pushing or updating a PR.
- Report the rounds, the reviewer model as the tool reported it, what the loop changed, the diff size before round 1 and at the end, any fix-on-fix chains, the decision log in short form, the "outside the diff" list, and anything still open.
- The verdict goes in the report to Colton, not in PR text. [Opening a PR](${CLAUDE_SKILL_DIR}/../../playbooks/opening-a-pr.md) keeps verdict lines out of PR prose.
