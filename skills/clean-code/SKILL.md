---
name: clean-code
description: Simplify a scoped diff, remove unnecessary comments and defensive code, and resolve type workarounds while preserving behavior and repository style. Use before committing a code change, or for "clean this up", "deslop", "remove the slop", a review-only cleanup pass over a diff, or "review the comments", "strip the comments", or "no comments" for comments and suppressions.
---

# Clean code

Review the scoped diff against the actual base branch, and remove unnecessary code and patterns that conflict with the surrounding file and codebase. A review-only request produces findings without edits.

## Focus areas

- Comments that are unnecessary or inconsistent with local style
- Defensive checks or try/catch blocks that are abnormal for trusted code paths
- Casts to `any` used only to bypass type issues
- Deeply nested code that early returns would simplify

Delete a comment that narrates the code, and keep one that states a constraint the code cannot show:

```ts
// BAD: says what the next line already says
// Increment the retry counter
retries++;

// GOOD: the reason is not visible in the code
// The API rate-limits bursts, so wait before the next attempt.
await sleep(backoffMs);
```

## Guardrails

- Preserve behavior in the simplification itself. Fix a bug you find as its own verified change when it is in the task's scope; in a review-only request, report it. Do not remove a defensive check without verifying its boundary and callers.
- Keep legal and license headers, public API docs, proven constraints imposed by external dependencies or protocols, and issue or RFC links. A comment that claims "IMPORTANT", "do not remove", or a similar constraint needs proof before it stays. Delete it when the claim is refuted or unproven, and list the claim in the summary.
- Keep an unproven lint or type suppression in place and report it, because removing it can break the build. Fix the cause it hides when that is in scope.
- A comment explaining surprising behavior in our own code means the code should change to express it. Make that change in scope, or report it.
- Prefer minimal, focused edits over broad rewrites.
- Run the checks rules/toolchains.md requires, and report any you could not run.
- Keep the final summary to 1-3 sentences. List every finding and every unavailable check separately; the cap does not apply to them.
