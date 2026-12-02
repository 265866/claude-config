---
name: resolving-merge-conflicts
description: Resolve an in-progress git merge or rebase conflict and finish it. Use when a merge or rebase stops on conflicting hunks.
---

# Resolving merge conflicts

1. **See the current state** of the merge or rebase, the git history, and the conflicting files. Honor the [resume marks](${CLAUDE_SKILL_DIR}/../../playbooks/pause-safely.md#resume-marks). When they hold this operation as withdrawn or blocked by withdrawal, leave it untouched and ask the user before resolving it. Run the owning playbook's review on files they mark unreviewed before step 5.

2. **Find the primary sources** for each conflict, to learn why each side made its change. Read the commit messages, PRs, and linked issues or tickets through access you already have.

3. **Resolve each hunk.** Preserve both intents where possible. Where they are incompatible, pick the one matching the merge's stated goal and note the trade-off. Do **not** invent new behavior. Resolve every hunk the evidence settles. When a hunk needs a product or preference decision that evidence cannot settle, leave the merge or rebase in progress with the settled hunks resolved, and ask about that hunk with both intents and a recommendation. Never `--abort` on your own, because it discards the resolution work. Abort only when the user asks.

4. **Run the project's checks** and fix anything the merge broke.

5. **Finish the merge or rebase.** Stage the resolved files and complete the operation with its own non-interactive command until all commits are applied. Use `git commit --no-edit` for a merge. For a rebase, use `GIT_EDITOR=true git rebase --continue` in bash, or `$env:GIT_EDITOR='true'` and then `git rebase --continue` in PowerShell, because `GIT_EDITOR` overrides `core.editor`. This completion commit belongs to this skill rather than the commit-agent, which stops on an in-progress merge. Push the result per CLAUDE.md (Authorization and ownership).
