### Feature

**You own the design. Plan, review, verify.** Choose execution using [the execution reference](../references/execution.md).

1. Trace the affected subsystem, as step 3 of [Investigation](investigation.md) describes.
2. Use `architect` when the change needs a material design choice. Follow settled conventions for a small or mechanical change; crossing a function boundary alone does not require competing designs. Stop before implementation when the choice needs the user's decision.
3. Record dependencies and shared-resource ownership in the plan, scaled to the work:
   - **Blocking first steps.** Gates run before fan-out.
   - **Independent workstreams.** Disjoint files, services, or layers parallelize. Shared writes serialize.
   - **Shared mutable state.** Split independent targets where useful ([Separate Before Serializing Shared State](../references/principles/separate-before-serializing-shared-state.md)). Give shared branches, lockfiles, integrations, and live UI sessions one owner.
4. Implement through the selected execution method. Give delegated units exact file ownership and success criteria, inheriting the configured model and effort unless CLAUDE.md allows another choice. Name the data shape and organizing structure before writing logic, per [Model the Domain](../references/principles/model-the-domain.md). Prefer a state machine over scattered booleans, a table/registry over branching, and a typed model over repeated shape assumptions.

   Compare independent alternatives through `architect` when they can resolve a consequential uncertainty, rather than for every stylistic choice. Non-trivial implementation gets fresh-context review regardless of how it was executed. Workers own their assigned unit; the coordinator arranges other phases and independent review.

   Follow the comment rules in CLAUDE.md (Verification and communication) for every file you produce, including delegated diffs. Keep edits narrow and re-ground upstream-derived files against source. Apply shared-primitive improvements to every consumer and verify each. Commit in small verified units.
5. Verify on the matching surface. "Inconclusive" or wrong-surface is not a pass. Flag it.
6. Deliver small, ordered commits. Stack follow-ups. Prepare new commits from working-tree changes with the **commit-agent** agent. Rewrite existing commits (rebase, squash, reorder) when it gives a clearer history, but rewrite only unpushed commits, or commits on a branch you created that nobody else has pushed to.
   Use [Sequence Work into Verifiable Units](../references/principles/sequence-verifiable-units.md): verify prerequisites before dependent work, allow independent units to run in parallel, check each unit before acceptance, and verify the combined artifact before calling it integrated. Deliver passing commits in dependency order.
7. If the design is contested, get a fresh-context review that challenges it with [the review rubric](../references/review-rubric.md) before delivering in step 8.
8. Run **Opening a PR** only when creation is explicitly requested or approved. Otherwise deliver the verified local result.

**Behavior-preserving restructure.** When the task changes structure but not behavior, pin current behavior before any structure moves with a characterization test, snapshot, or equivalence harness. Type check and lint are not a pin. Delete dead code and one-caller wrappers before adding the new shape, and commit the subtraction before the reshape. Move in small steps that keep the pin green, and migrate every caller and delete the old API in the same wave unless external users depend on it. Spot-check every rename against the files, because renames miss strings, prose, and back-references. Prove behavior is unchanged on the real artifact with an old-versus-new diff, a replayed baseline, or a smoke run on the matching surface. Revert a reshape that does not lower reader load ([Minimize Reader Load](../references/principles/minimize-reader-load.md)). A bug or missing feature found along the way becomes its own unit after the structural change.

Keep coupled edits under one owner until dependencies are settled. Use native dependent phases or independent batches when their coordination warrants it; direct tools or small delegation are sufficient otherwise. The coordinator owns the execution plan, and workers do not restart routing. Update the plan when evidence changes a dependency or a delegation boundary, and report the change. Tasks displays coarse milestones rather than duplicating the worker graph.

**Reply:** what you built, what you chose and why, relevant dependencies and ownership, remaining limitations with their blockers, and only the decisions that need the user (ask-first actions or product choices). Tables for design alternatives.
