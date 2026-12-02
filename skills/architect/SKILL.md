---
name: architect
description: "Design caller usage, types, and module boundaries before building, then implement against the design. Use for 'architect this', 'design this', or an unsettled ownership, API, state, or layering choice, not for settled designs or mechanical edits."
---

# Architect

Design before implementing when the task has an unresolved consequential design choice. Sketch caller usage, types, signatures, and boundaries deep enough to settle that choice, then fill in code against the sketch. If implementation disproves the sketch, redesign it.

The coordinator picks the executor through [execution guidance](${CLAUDE_SKILL_DIR}/../../references/execution.md). A candidate runner owns one design and follows `references/runner-prompt.md`.

## Phase A: Ground the problem

Trace every system the new code touches, as step 3 of [Investigation](${CLAUDE_SKILL_DIR}/../../playbooks/investigation.md) describes. Naming a file isn't grounding. Produce a model that cites files and functions. If the design redefines ownership or layering, also find out why the existing shape exists, as that playbook's step 4 describes, so the reason becomes a constraint, not a guess.

Skip Phase A only for greenfield work with no surrounding system.

## Phase B: Sketch

Compare whole shapes, not point fixes inside one shape. If existing code or an approved design already settles the shape, write one sketch and skip the comparison. If the user asks for competing designs anyway, say why you think they are unnecessary, then run them.

To compare:

1. Set criteria. Write 3-6 concrete, gradeable criteria for this choice, including interface depth and the one-file test below. Keep the criteria from the runners.
2. Fan out. Give two or three runners the same task, a named design direction each when you assign one, the Phase A grounding, and their own subdirectory of the design directory that Outputs names. Runners never get a worktree or the user's repository. Runners receive runner-prompt as text, where relative links don't resolve, so give them absolute paths to `references/rationale-template.md` and to the principle files runner-prompt links. Each runner returns a package shaped by that template and a short rationale naming what it rejected.
3. Retry a failed runner at most once, and only when its partial output shows a recoverable cause. Use a fresh runner with the same task and direction plus every later directive sent to the runners, in a fresh subdirectory. A direction still missing after that is a stated gap, not a completed comparison.
4. Judge. Once every runner has finished, give one fresh read-only judge the criteria and the packages by neutral label. It scores every criterion and recommends a base.
5. Pick and graft. Read every package in full and score it yourself. Investigate a disagreement with the judge for bias or an ambiguous criterion. Pick the strongest base. Between close candidates, prefer the one a future maintainer can extend without breaking invariants, then the smaller public surface. Fold in by hand the one or two ideas worth taking from the others, so the result keeps one coherent model. When the packages converge, deliver the shared shape. Never average divergent designs.

Screen every candidate against [`references/design-red-flags.md`](references/design-red-flags.md) before synthesis, and revise or reject one that shows a flag. Assume the next contributor is an agent that sees only the files it opened, copies the nearest example, and takes the shortest path that compiles. Prefer the design where a change that looks right from one file is right for the whole repo, and the one that hides more complexity behind a smaller public surface.

Record the choice in the rationale's "Synthesis decision" section: the base, each graft and its source, the rejections, any dropout, and the judge's verdict. For a settled design, record why comparison was unnecessary. When the user asked for a comparison anyway, also record that request.

## Phase C: Agree (opt-in)

When the user already authorized the design scope, choose among the alternatives yourself, record why, and proceed. Pause for sign-off only when the user asks, with "/architect with checkpoint", "stop and show me before implementing", or similar. A design-only request changes the repository only as Outputs allows for requested prose.

Keep the synthesized sketch and its prose uncommitted in the design directory. Phase D implements it where the governing playbook implements, bringing each sketch file into that tree as it implements it, so the playbook's checks keep passing. The Phase D commit rule, which also governs a pause checkpoint, is to commit nothing from the sketch until Phase D has implemented all of it, with no `not implemented` body or `// TODO` pseudocode left. After that, commits follow the governing playbook. Keep the usable product in place until the replacement works and is verified. For pressure on the design before implementing, have a fresh-context reviewer challenge the sketch with [the review rubric](${CLAUDE_SKILL_DIR}/../../references/review-rubric.md).

If the user pushes back on the shape, at a checkpoint or later, treat it as Phase A evidence. Re-ground and rerun Phase B before writing more code.

## Phase D: Implement against the sketch

The synthesized sketch is the contract. Replace `not implemented` bodies with code and pseudocode with logic. Surface each deviation instead of absorbing it. If a function needs a parameter the sketch didn't anticipate, decide whether the sketch was wrong, a requirement was missed, or the implementation is overreaching.

## Phase E: Scrap when the architecture is wrong

If implementation keeps producing friction the sketch can't absorb, throw the sketch out instead of bolting fixes onto it, per [Redesign from First Principles](${CLAUDE_SKILL_DIR}/../../references/principles/redesign-from-first-principles.md) and [Fix Root Causes](${CLAUDE_SKILL_DIR}/../../references/principles/fix-root-causes.md). Look for a pattern, not single instances:

- The same shape of workaround appearing repeatedly across unrelated code.
- Multiple unrelated edge cases that all need special-case branches.
- Types that need escape hatches (`any`, casts, optional fields always set in practice) to compile.
- The "we need a lock" reflex when the sketch said the state wasn't shared.
- Callers having to know the abstraction's internal rules to use it.
- Two or more independent Phase D deviations of the same shape across the implementation.

A few edge cases don't condemn an architecture. Complexity in the data is not complexity in the design.

When you scrap:

1. Trace what has been built, as Phase A traces the existing system.
2. Redesign as if the new constraints had been day-one assumptions.
3. Subtract before adding, per [Subtract First](${CLAUDE_SKILL_DIR}/../../references/principles/subtract-first.md). The new sketch should be smaller than the old one before it grows.
4. Return to Phase B. Repeat the comparison only when new evidence warrants it.

## Outputs

Write the caller's usage first and derive the type sketch from it: one file of new types and signatures for a small change, or a module map plus type definitions for larger work. The rationale follows `references/rationale-template.md`, including the usage sketch and the synthesis decision.

Write the sketch, the runners' subdirectories, and each prose file the user did not ask for in the repository to a design directory in the OS temporary directory. Deliver the prose files (rationale, module map, usage notes) with the reply, and keep them out of every commit unless the user asked for them in the repository. At the end, list what remains in the design directory with its path. Prose the user asked for in the repository lands in the implementation commit. Without implementation, write it uncommitted at the requested path after synthesis, unless the user also asked for a commit.
