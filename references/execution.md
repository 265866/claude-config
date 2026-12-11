# Execution mechanics

The main coordinator selects the procedure and execution method using CLAUDE.md. Read the relevant sections here when coordinating work. Domain skills still own their required checks, independence, evidence, and acceptance criteria. These mechanics do not replace those requirements.

## Frame the run

Record the authorized outcome, input revision or source scope, required work units, dependency order, owned resources, verification boundary, and stopping point. Define a finite worker/round budget and an observable deadline when work can stall. Count investigation, implementation, review, retries, and synthesis in that budget. CLAUDE.md names two exceptions. The review-loop skill runs without a round budget or deadline unless the user names a cap, wherever this reference asks for one. The upstream sync review loop in UPSTREAM.md step 10 has no round limit, by the user's choice.

Prefer an existing deterministic command for a known transformation. Validate a newly authored transformation like any other code change. A long wait or a large file count alone does not require agent orchestration.

Use one executor per run. Native Workflow schedules its nodes; an ordinary coordinator owns a smaller delegated run. Native Tasks shows the matched playbook's steps and other coarse milestones. Keep design and acceptance in the Markdown plan rather than copying runtime node status into a second checklist.

Stop the work that depends on an unresolved product or preference decision (including overriding a design the user chose) or on an unapproved ask-first action in CLAUDE.md (Authorization and ownership). A proven defect, failing check, or reviewer finding is none of these, except an `ask` result below or a reviewer's requested change that Babysit step 8 sends to the user. Resolve it within the run. Repair what is proven and in scope, report proven defects outside it, classify automated-review findings with references/review-bot-triage.md (an `ask` result is such a decision), and dismiss other disproven findings with evidence. Investigate other unproven findings until they are proven or disproven, or report them as unverified. Prepare the evidence and recommendation and return the decision to the main conversation. Work that depends on it waits until it is resolved; independent work continues, in this run or the next. Orchestration authorization is not approval for an ask-first action.

## Independent batches

Use a manifest of stable work-unit IDs and their input scope. Partition by coherent responsibility, source group, or dependency boundary rather than one agent per file by default.

Run independent investigations or transformations in bounded batches. Each unit has its own ownership and result. A verification stage checks findings against current sources or artifacts. Synthesis receives verified findings, unresolved contradictions, and coverage gaps.

Track each required manifest entry through its returned result. A failed, stopped, missing, or null result is a gap. Retry only after inspecting partial artifacts and identifying a recoverable cause. Do not discard absent results and then claim complete coverage.

For candidate races, preserve the skill's declared selection rule. For source research, copied claims are not independent corroboration. Resolve disagreements with evidence rather than majority votes or averaged confidence.

## Dependent phases

Run prerequisites before their consumers. Define the artifact and revision each phase accepts. Preserve required independent contexts for candidate creation, critique, judging, and implementation review.

Use one owner for a shared schema or interface. Dependent workers consume the accepted revision. Parallelize only independent consumers. One integration owner accepts outputs and checks the combined artifact.

For candidate/critique/selection, each candidate explores its assigned approach without restarting the enclosing comparison. Give the judge the original requirements, candidate artifacts, and the domain rubric. Candidate selection stops when the choice would override a design the user chose.

For migrations, prove a pilot before expanding to dependent waves. Run per-unit checks and combined integration checks. Do not call isolated passing patches an integrated result.

## Bounded work/check/repair

Run the real checker, inspect failures, repair the authorized defect, and check again. Define success, failed verification, missing prerequisites, no progress, and maximum rounds before starting.

Independent review remains a separate fresh stage when required. A review that repeats until a reviewer approves follows the [review-loop](../skills/review-loop/SKILL.md) skill's rules on materiality, fix-on-fix chains, nits, and the size tripwire, whatever runs it, and each reviewer's brief carries that skill's rating lines. A failed check is evidence for a targeted repair of its cause, including a cause outside the original diff that blocks the goal. It does not justify unrelated changes. Domain limits such as architect's single candidate retry remain binding even when a general pattern supports retries.

Stop when the condition is met, evidence cannot resolve the next step, ownership would change, or the budget is exhausted. Preserve partial work and report its actual state. Timed wakes are not needed merely because this computation repeats.

## Worker contract

Give each worker:

- Its unit/stage ID, role, requested outcome, and assigned scope.
- The original requirements relevant to that stage and absolute paths to needed domain guidance.
- The accepted input artifact, expected base revision, and applicable source access.
- Exclusive writable resources or an explicit read-only assignment.
- Real verification commands, acceptance conditions, budget/deadline, and stopping conditions.
- The result shape needed by the next stage.

Workers execute this stage only. Enclosing routing is already satisfied. They do not rerun global procedure selection or create another scheduler. Return missing prerequisites and proposed scope changes to the coordinator. Writers share the codebase, preserve others' edits, and accommodate outputs outside their ownership. A worker whose stage outgrows its context uses targeted reads and compact summaries, and when that is not enough, it returns BLOCKED with the unfinished scope instead of widening the stage or delegating further.

When a worker will read web pages, its brief either assigns it the agent Chrome, to one owner at a time as Resource ownership requires, or asks for blocked URLs in its result. A worker without the agent Chrome does not run it and reports the pages it could not read. A worker assigned the agent Chrome reports pages that stay blocked there as blockers with the blocker type agent-chrome reported, such as `captcha`, not as blocked URLs.

Use compact structured results when the next stage branches on them. Include unit/stage ID, status, artifact/evidence paths, actual base/result revision when relevant, check commands and outcomes, findings with severity/confidence, partial changes, blocked URLs when a worker without the agent Chrome reads web pages, actions taken (installs, pushes, sign-ins, external operations) with their targets, each directive received mid-run and how it was handled, and blockers. Use PASS, ISSUES, BLOCKED, or INCONCLUSIVE as appropriate. PASS means the acceptance condition is met (non-blocking observations that are not defects may accompany it), ISSUES means proven defects remain, BLOCKED means a prerequisite, access, or capability was missing, and INCONCLUSIVE means the evidence could not decide. When a proven defect exists, report ISSUES and list any missing prerequisites as blockers; use BLOCKED only when no defect is proven. Domain skills use this same set for worker stage results unless they define their own outcome set for a specific deliverable (for example agent-chrome's worker report); map such outcomes onto these four when a later stage branches on them. A worker result that uses a domain skill's own report format or outcome set still includes the mid-run directive and actions-taken fields. When you hand a worker a skill's template or report format, append whichever of those two fields it lacks, plus the blocked-URL field when a worker without the agent Chrome reads web pages, to its result shape. A worker that cannot receive mid-run messages, such as an agent-chrome browser worker, omits the mid-run directive field but keeps actions taken. An agent-chrome browser worker reports unreadable pages as blockers in its own report instead of blocked URLs. Output-schema validation does not establish factual correctness.

Reviewers receive the original request, actual artifact/diff, and relevant evidence rather than the implementer's conversation or reasoning, except what CLAUDE.md allows, such as the review-loop decision log. Ordinary fresh agents start without conversation history. Do not use a conversation fork for independent review. Shared standing instructions do not substitute for supplying the concrete task facts.

The main coordinator accepts results, resolves findings, integrates changes, and writes the user answer. A worker does not need main-session Task tools to begin or finish its stage.

## Native Workflow

Load the installed workflow-authoring skill before writing or editing native JavaScript so the current runtime API is in context. Use the available native Workflow tool. Do not launch an ordinary Bun script and describe it as a native workflow.

Native scripts coordinate agent(), pipeline(), parallel(), phase(), and their structured results. Other runtime facilities, including budget and nested workflow(), must follow the installed authoring reference. Keep orchestration small and task-specific. Use a schema when later phases need machine-readable worker output.

Native agent options differ from ordinary Agent arguments. Use the installed API's agentType (set to the definition [Ordinary delegation](#ordinary-delegation) names for the stage), label, phase, schema, and worktree isolation where appropriate. Do not copy subagent_type or run_in_background into native JavaScript. Omit per-run model and effort overrides unless CLAUDE.md allows another choice. The bundled agent definitions inherit the session policy; other definitions and environment overrides can select different defaults. Keep the configured effort cap.

Agents start fresh. Supply their task facts and absolute resource paths; they do not inherit the main conversation's file reads or invoked skills. The native script itself has no direct filesystem, shell, or module-loading access. An agent runs Bun helpers or other project commands. Do not import the bundled helpers into the workflow sandbox.

Ordinary child agents do not launch Workflow themselves. Keep graph coordination in the main coordinator's script. The authoring reference supports bounded script-level nesting; use it only for a concrete composed procedure, not an extra coordinator layer.

Use runtime-generated script files for one-off runs. Saved personal scripts belong under the active profile's workflows/ only when reusable workflow/profile maintenance is requested. Every native script, saved or one-off, starts with a literal export const meta object containing name and description (and phases when used). Saving a recurring procedure is a separate choice from executing this task.

If Workflow is unavailable, report the capability limit and choose an available execution method that still satisfies the domain obligations. Do not invent a tool or silently omit required coverage and review.

## Ordinary delegation

Use the native Agent tool for a few bounded specialists. Implementation stages, and investigation that may edit, use the engineer definition; local commit preparation uses commit-agent, after writers in that working tree finish; version-specific package, SDK, CLI, or API questions use source-docs-researcher. Read-only investigators, researchers, and fresh independent reviewers use general-purpose with a narrow role and applicable tool restrictions, and the brief carries their boundaries. Explore only runs broad read-only searches, because it locates code from excerpts and does not review or audit. A brief or skill that names a type on purpose keeps it. Delegate a bounded analysis whose raw output would crowd the coordinator's context, such as verbose logs, screenshots, or large documents and artifacts, and keep only the worker's summary and artifact paths in the main thread.

Use the ordinary Agent schema exposed in the current session. Inputs typically include description, prompt, subagent_type, and worktree isolation; use only the fields the current schema actually lists. Use run_in_background only when fork mode is off and the tool exposes it. Omit per-run model overrides unless CLAUDE.md allows another choice; the bundled definitions inherit the session, while other definitions or environment overrides can select a different default. Do not invent readonly, environment, cloud_base_branch, or resume arguments. Shell and MCP access can mutate state; prompt scope and actual tool restrictions both matter.

Results return to the spawning parent. Collect the actual terminal results and supervise expected completion/output. Messaging is not a liveness probe. Do not require an invented main recipient, mailbox file, or completion inbox.

When you delegate new work, give it to a fresh agent with a consolidated brief: the original brief, every later directive that applies to that work, whether sent to its agent, to all workers, or only to you, and, when the work continues an earlier agent's change, that agent's report and branch. This holds for a fix round, a follow-up, a retry, and the next queue item, except a candidate retry in a design comparison, which follows [architect](../skills/architect/SKILL.md)'s Phase B and leaves out directives given only to you. A fresh writer continuing a change works in that change's existing worktree and branch, without new isolation. An independent review round is different. Its reviewers get the reviewer scope above, not the implementer's report or reasoning. Hand new work to an existing agent, by resuming or messaging it through the native mechanism such as SendMessage with its real ID, only when the work needs state that lives in that agent and is costly to move: uncommitted changes outside a worktree the next agent can open, or a process it still runs, such as a dev server, a simulator, or a watcher. A stop or hold order to a running agent is not new work. A role such as a PR owner outlives its agent. Once that agent returns, a fresh agent takes the role's next round, unless the exception above applies. A message to a running agent arrives at its next tool round. If the agent finishes first, its reply to the message may come later as a second result, or not at all. Treat a directive as received only when the agent's report acknowledges it, and carry any other directive into the next brief. Acknowledgement is not proof, so verify the work itself from the artifact.

Native Agent nesting normally permits three layers below the main conversation, but availability does not authorize an assigned worker to expand its scope. The coordinator owns extra stages and ownership changes.

## Resource ownership

Assign shared schemas, lockfiles, branches, worktrees, browser tabs/login sessions, ports, CI controls, and external records as well as files. Use one owner for live UI reproduction and serialized measurement. Other workers can inspect sources independently.

Worktree isolation does not guarantee the desired base. Native worktrees can default to the remote default branch, and agent options do not select a base SHA. Give the writer the accepted revision and require it to establish and verify that revision in its actual worktree before editing. Alternatively, assign an explicitly prepared worktree without automatic isolation, or use disjoint ownership where appropriate. Preparing the parent checkout alone does not establish the child base. Uncommitted parent changes are not automatically present in a new worktree; supply an accepted artifact and explicit transfer instructions when those changes are required. Return BLOCKED if the required input cannot be established safely.

Do not assume independent file edits are independent behavior. Verify shared interfaces and integrate through one owner. A failing worker may leave useful changes or completed side effects; inspect files and receipts before retrying. Preserve other owners' changes.

A native graph does not install services, connect accounts, create event triggers, or make a shared browser session parallel-safe.

## Supervision and time

Set observable completion/output checks and finite deadlines. Native workflow progress helps supervise agents; domain success still depends on actual evidence. Use available run/agent stop controls for a stalled run rather than silently detaching it.

Use Monitor for a native output stream when available, or a bounded process wait that checks exit status and expected artifacts. Monitor is unavailable under some providers/telemetry settings. Its documented deadlines are up to thirty minutes. In one-shot print mode, the wait for running background work before exit defaults to ten minutes; this profile's settings.json raises that ceiling to sixty minutes through CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS. Stop finished monitors with TaskStop.

A watcher, Cron task, or scheduled wake serves an external-state wait or authorized recurrence. It supplements the selected executor. Inspect existing scheduled tasks before adding another. A status question does not authorize ongoing polling, CI reruns, repair, publication, or landing.

Use native goal tracking only for an explicitly requested sustained outcome. Self-paced loops, background Bash, and monitors are not restored on resume. Eligible fixed Cron tasks can be restored; expired recurring or past one-shot tasks are not. Confirm actual restored state rather than duplicating the schedule.

## T3 Code

T3 Code's tools come from its `t3-code` MCP server. Use them only when this session runs in a T3 thread, which a call such as `t3_worktree_status` confirms. `t3_thread_configure`, called without `threadId`, returns this thread's ID. When they are not listed, load them with one ToolSearch call, then try one direct call. When that fails, or the session is not in a T3 thread, use the method that the playbook or rule that sent you here gives for sessions outside T3.

- Only the main conversation calls `watch_pull_request`, asks the user with AskUserQuestion, and owns thread schedules. A worker or a delegated T3 task returns those needs to it in its result. Every `delegate_task` brief, on top of any skill's own list, tells the child that it is a delegated task.
- Between babysit runs, a wait that qualifies for Babysit's T3 standby uses `watch_pull_request`. The watch wakes the thread when a check fails, required checks pass, someone else comments or reviews, or the branch conflicts. It does not wake on a merge, a close, or a merge-queue removal. A watch also ends when the thread settles or is archived. Unwatch with `unwatch_pull_request`. Merging a linked PR can settle the thread, so a standby re-arms its watches at the end of a run that finds the thread settled, and its deadline covers the gap. At the end of a run it also watches any newly qualifying PR.
- Link each PR the thread opens with `link_pull_request`, or several with `link_pull_requests`, as Opening a PR says.
- End a standby as Babysit's T3 standby says, so the thread leaves the Working list. A reply that ends a turn while standing by keeps the standby.
- Watches and thread schedules belong to the thread, so they outlive the session. Read `list_scheduled_tasks` before adding a schedule. `list_thread_pull_requests` lists the thread's linked PRs, not its watches, so a resume note records which PRs were watched. Disable or delete your own schedules when their purpose ends.
- A delegated T3 task (`delegate_task`) notifies the parent when it finishes. Do not poll it. Read `task_status` only after its completion notice arrives. Past its deadline the task may still be running, so check the child thread's status with `t3_thread_read` first, as pause-safely does, and read `task_status` once it has finished. Stop a stalled one with `task_cancel`.

## Evidence, project facts, and resume

Native Workflow can replay completed calls and resume interrupted work within the same Claude session. A fresh session is not the same replay context. Failed, interrupted, or changed calls can rerun and invalidate later work. Inspect the actual run state before choosing resume versus a new bounded run.

Reconcile the current revision, sources, partial changes, and external-operation receipts. Revalidate evidence affected by changes. Cached output is not current proof. Do not replay a non-idempotent external action just because its agent failed to return a report.

Use a project/run-scoped evidence ledger when work spans runs. One coordinator accepts worker evidence into it. Bind code verdicts to the exact PR and head SHA; bind source claims to provenance and relevant source/retrieval dates. Keep unresolved gaps and decisions visible.

The Orchestrate store's plain files hold coarse cross-run work-unit metadata, exact-head verdicts, stack branch/base/PR relationships, decision gates, standing orders, landing records, and withdrawal details. They do not dispatch agents or form a completion inbox. Unit state describes project progress, not individual agent lifecycle. Native run state is the authority for active/completed nodes and retries.

The Orchestrate store's `ledger.tsv` records the evidence level behind an accepted verdict rather than the PASS/ISSUES/BLOCKED/INCONCLUSIVE status itself. Record a PASS as `live-ui-verified`, `unit-test-verified`, or `type-check-only`, according to the strongest evidence that supports it. Record ISSUES as `verifier-failed`, and record BLOCKED or INCONCLUSIVE as `verifier-blocked`.

Run helpers by resolved absolute paths, for example `bun "<profile>/tools/workflow/watch-pr/watch-pr.ts" --owner <owner> --repo <repo> --pr <number> --status-only`. Other helpers provide plan checks, decision logging, and worktree inventory. Current Git/GitHub observations remain necessary even when a prior ledger receipt exists.

## Validate routing changes

Evaluate ordinary task prompts in fresh Claude sessions using the active profile and actual tool traces. Preserve realistic artifacts and independently check outcomes. Do not tell the candidate the intended tool choice or ask it to recite applied skills.

Cover a narrow fix, a simple explanation, a deterministic bulk rename, a partitioned audit with finding verification, dependent schema/caller edits, cross-source contradictions, real UI reproduction, missing required configuration, a long external wait, failed workers, and resumed work with stale evidence. Include a prompt whose discovered partition changes after work starts.

Check justified executor selection, skill discovery, coverage, independent review, ownership, stopping conditions, and actual results. A failed worker cannot produce complete coverage, and a run missing required configuration cannot pass as working. Record model/version and settings for reproducibility.

Static frontmatter/path validation and helper tests prove their own boundaries. They do not prove model routing. If authentication or live-model access is unavailable, report the skipped fresh-session checks explicitly.
