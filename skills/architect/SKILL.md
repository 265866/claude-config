---
name: architect
description: "Ground consequential design choices, sketch caller usage, types and module boundaries, and verify implementation against the chosen design. Use for architecture requests or unresolved ownership, API, state, or layering decisions. Skip candidate comparisons for settled designs and mechanical edits. Also use for 'architect this' or 'design this'."
---

# Architect

Design before implementing when the task contains an unresolved consequential design choice. Sketch caller usage, types, signatures, and boundaries at the depth needed to resolve that choice. Fill in code against the chosen sketch. If implementation disproves the sketch, redesign it.

The main coordinator selects the executor using [execution guidance](${CLAUDE_SKILL_DIR}/../../references/execution.md). This skill defines the design stages. An assigned candidate owns one design only and follows `references/runner-prompt.md`; it does not rerun the enclosing procedure.

## Start

1. Ground
2. Sketch
3. Agree
4. Implement
5. Scrap

## Phase A: Ground the problem

Build a real mental model of every system the new code touches. Trace the relevant subsystems as step 3 of [Investigation](${CLAUDE_SKILL_DIR}/../../playbooks/investigation.md) describes.

Naming a file isn't grounding. Produce a traced model that cites files and functions. If the design redefines ownership or layering, also establish why the existing shape exists, as that playbook's step 4 describes, so the rationale becomes a constraint, not a guess.

Skip Phase A only when the work is genuinely greenfield with no surrounding system to integrate.

## Phase B: Sketch

For an unresolved consequential choice with materially different viable approaches, run a comparison from the Phase A grounding.

1. Frame. Write 3-6 concrete gradeable criteria for this choice, including interface depth and the one-file-change test below. Keep the criteria from the runners.
2. Fan out. Give two or three independent runners, which inherit the profile model, the same task, a named design direction each when the frame assigns one, the Phase A grounding, and their own subdirectory of the design directory that Outputs names. Runners never get a worktree or the user's repository. Resolve `references/runner-prompt.md` and `references/rationale-template.md` for their assignments. Runners get runner-prompt as text, where its relative links have no base, so give the runner brief absolute paths to the rationale template and the principle files runner-prompt links. Each runner produces a package shaped by that template and returns a short rationale naming what it rejected. Retry a failed runner at most once, and only after its partial output shows a recoverable cause, as a fresh runner with the same task and direction plus every later directive sent to the runners, in a fresh subdirectory. A direction still missing after that stays a stated gap, not a completed comparison.
3. Judge. Once every runner has finished, give one fresh read-only judge the criteria and the packages by neutral label. It scores every criterion and recommends a base.
4. Pick and graft. Read every package end to end and score it against the criteria yourself. Investigate a disagreement with the judge for bias or an ambiguous criterion. Pick the base with the strongest scores. Between close candidates, prefer the one a future maintainer can extend without breaking invariants, then the smaller public surface. Fold in by hand the one or two ideas worth taking from each other package, so the result keeps one coherent model. When the packages converge, deliver the shared shape. Never average divergent designs.

Compare at least two structurally distinct viable approaches when that choice warrants independent exploration. Whole-shape alternatives matter more than point fixes inside one shape. When existing conventions or an already approved design settle the shape, produce one proportionate sketch and proceed within that scope; do not force a second candidate unless the user explicitly asked for competing designs, in which case say why comparison looks unnecessary and run it.

Screen every candidate against [`references/design-red-flags.md`](references/design-red-flags.md) before synthesis. Reject or revise a candidate that shows any red flag. For a design the user chose, report the red flag instead of overriding the design. Assume the next contributor is an agent that sees only the files it opened, copies the nearest example, and takes the shortest path that compiles. Prefer the design where a change that looks right from one file is right for the whole repo.

Compare viable candidates on interface depth. Prefer the design that hides more complexity behind a smaller, simpler public surface. A rich interface can keep call chains short by concentrating capability instead of scattering it across layers.

The comparison returns one synthesized design package. Record the choice in the rationale's "Synthesis decision" section, with the base, the grafts and their source, the rejections, any dropout, and the judge's verdict. For a settled design, record why comparison was unnecessary; when the user requested a comparison anyway, also record that request and the comparison's base, grafts, and rejections.

## Phase C: Agree (opt-in)

Proceed to implementation when the user already authorized that design scope. Choose among the alternatives yourself, including a materially different architecture (as CLAUDE.md defines it), and record why. Report a materially different choice and its reason prominently. Overriding a design the user chose is a product decision for the user. A design-only request changes the repository only as Outputs says for prose the user asked for there.

Opt in to a checkpoint when the invoker explicitly asks: "/architect with checkpoint," "stop and show me before implementing," or similar. Then surface the synthesized design and pause for sign-off.

Keep the synthesized sketch uncommitted in the design directory that Outputs names, with its prose. Phase D implements it where the governing playbook implements, bringing each sketch file into that tree as it implements it, so the governing playbook's checks keep passing. Phase D commit rule, which also governs a pause checkpoint: commit nothing from the sketch until Phase D has implemented all of it, leaving no `not implemented` body or `// TODO` pseudocode; commits then follow the governing playbook. Keep the usable product in place until the replacement reaches a verified working state. For adversarial pressure on the design before implementing, have a fresh-context reviewer challenge the synthesized sketch with [the review rubric](${CLAUDE_SKILL_DIR}/../../references/review-rubric.md).

If the human pushes back on the shape (in a checkpoint or after the fact), treat that as Phase A evidence. Re-ground and re-run Phase B before writing more code.

## Phase D: Implement against the sketch

Replace `not implemented` bodies with code, pseudocode with logic. The synthesized sketch is the contract.

Deviations from the sketch are signal worth surfacing, not friction to absorb silently. If a function needs a parameter the sketch didn't anticipate, ask whether the sketch was wrong, the requirement was missed, or the implementation is overreaching.

## Phase E: Scrap when the architecture is wrong

If implementation keeps producing friction the sketch can't absorb, throw the sketch out. Don't bolt fixes onto a wrong design, per [Redesign from First Principles](${CLAUDE_SKILL_DIR}/../../references/principles/redesign-from-first-principles.md) and [Fix Root Causes](${CLAUDE_SKILL_DIR}/../../references/principles/fix-root-causes.md).

The signal is a *pattern*, not single instances. Tells:

- The same shape of workaround appearing repeatedly across unrelated code.
- Multiple unrelated edge cases that all need special-case branches.
- Types that need escape hatches (`any`, casts, optional fields always set in practice) to compile.
- The "we need a lock" reflex when the sketch said the state wasn't shared.
- Callers having to know the abstraction's internal rules to use it.
- Two or more independent Phase D deviations of the same shape across the implementation.

Use judgment. A few edge cases don't condemn an architecture. Some problems are legitimately complex. Complexity in the data is not complexity in the design.

When you scrap:

1. Trace what has been built, as Phase A traces the existing system.
2. Redesign as if the new constraints had been day-one assumptions, per redesign-from-first-principles.
3. Subtract before adding, per [Subtract First](${CLAUDE_SKILL_DIR}/../../references/principles/subtract-first.md). The new sketch should be smaller than the old one before it grows.
4. Return to Phase B and reassess the unresolved choice. Repeat comparison only when new evidence warrants it.

## Outputs

The caller's usage is written first and the type sketch derived from it. One file with new types and signatures for small changes. Module map plus type definitions for larger work. The rationale accompanies it, shaped per `references/rationale-template.md`, including the usage sketch and the synthesis decision. The prose files (rationale, module map, usage notes) are delivered with the reply and kept out of every commit unless the user asked for them in the repository. Write the sketch, the runners' subdirectories, and each prose file the user did not ask for in the repository in a design directory in the OS temporary directory. At the end, list what remains there with its path. Prose the user asked for in the repository lands in the implementation commit; without implementation, write it uncommitted at the requested path after synthesis, unless the user also asked for a commit.
