# Upstream

Most of this profile started as a port of
[pstack](https://github.com/cursor/plugins/tree/main/pstack)
by [Lauren Tan (poteto)](https://x.com/poteto).
It was adapted from a Cursor plugin to Claude Code, then changed heavily.

A few skills come from
[cursor-team-kit](https://github.com/cursor/plugins/tree/main/cursor-team-kit),
the Cursor plugin that pstack relies on for UI control, CLI control, and code cleanup.

Both are MIT licensed. Their license texts are in [`licenses/`](licenses/).

## Base commit

Both plugins come from the same commit of `cursor/plugins`:

| Plugin | Version | Commit |
| --- | --- | --- |
| pstack | 0.15.36 | [`c742dd6`](https://github.com/cursor/plugins/tree/c742dd61706fbacc1b95f1a20b7b988cf096ce6c/pstack) |
| cursor-team-kit | 1.2.0 | [`c742dd6`](https://github.com/cursor/plugins/tree/c742dd61706fbacc1b95f1a20b7b988cf096ce6c/cursor-team-kit) |

Full hash:

```text
c742dd61706fbacc1b95f1a20b7b988cf096ce6c
```

## Where each file came from

Each entry reads **local path** ← upstream path.
Upstream paths are relative to the plugin's directory in `cursor/plugins`.
Anything not listed here is original to this profile.

### From pstack

**Instructions and playbooks**

- `CLAUDE.md`, `references/execution.md`, and `references/principles.md`
  ← `skills/poteto-mode/SKILL.md`, rewritten
- `playbooks/` ← `skills/poteto-mode/playbooks/`
- `playbooks/figure-it-out.md` ← `skills/figure-it-out/SKILL.md`, converted from a skill to a playbook
- `references/review-bot-triage.md` ← `skills/poteto-mode/references/bugbot-triage.md`

**Tools**

- `tools/workflow/watch-pr/`, `tools/workflow/bootstrap.ts`, `tools/workflow/package.json`, and
  `tools/workflow/bun.lock`
  ← `skills/poteto-mode/scripts/`
- `tools/workflow/check-plan.ts` ← `skills/poteto-mode/scripts/check-plan.mjs`, ported to TypeScript
- `tools/workflow/worktree-audit.ts` ← `skills/poteto-mode/scripts/worktree-audit.sh`, ported to TypeScript
- `tools/workflow/decision-log.ts` ← `skills/show-me-your-work/scripts/log.sh`, ported to TypeScript
- `tools/workflow/file-guard.ts` and `tools/workflow/helpers.test.ts`
  ← the lock helper and tests for the ported scripts above

**Agents**

- `agents/engineer.md` ← `agents/poteto-agent.md`

**Renamed skills**

- `skills/edit-prose/` ← `skills/unslop/`

**Moved and merged files**

- `references/review-rubric.md` ← `skills/interrogate/references/rubric.md`,
  with the proof ladder from `skills/blast-radius/` added as its Blast Radius section
- `playbooks/investigation.md` ← `skills/poteto-mode/playbooks/investigation.md`,
  with the output shapes of `skills/how/` and `skills/why/` written into it
- `playbooks/pause-safely.md` ← `skills/poteto-mode/playbooks/pause-safely.md`,
  with `skills/poteto-mode/playbooks/session-pickup.md` added as its Resume section
- `skills/architect/` ← `skills/architect/`,
  with the comparison steps of `skills/arena/` written into its Phase B

**Skills with the same name upstream**

These come from the skill of the same name under pstack's `skills/`:

`benchmark-checklist`, `recall`, `show-me-your-work`,
`technical-writing`, and `typescript-best-practices`.

**Principles**

- `references/principles/<name>.md` ← `skills/principle-<name>/SKILL.md`.
  They moved out of the skill menu into reference files, with the frontmatter dropped
  and the description's trigger kept as an "Apply when" lead.
  As skills they cost about 5,800 characters of menu text in every session, and agents read them by file path anyway.
- `references/principles/subtract-first.md` ← `skills/principle-laziness-protocol/`,
  `skills/principle-subtract-before-you-add/`, `skills/principle-migrate-callers-then-delete-legacy-apis/`,
  and `skills/principle-outcome-oriented-execution/`, merged into one file.
- `skills/principle-never-block-on-the-human/` and `skills/principle-guard-the-context-window/` were dropped.
  [Removed on purpose](#removed-on-purpose) says why.

### From cursor-team-kit

- `skills/control-cli/` ← `skills/control-cli/`
- `skills/control-ui/` ← `skills/control-ui/`
- `skills/clean-code/` ← `skills/deslop/`

## Removed on purpose

This profile ported these from pstack and later removed them.
A later sync recommends skipping them and their upstream changes.

- `skills/bro/`, ported as `plain-language`.
  CLAUDE.md's "simpler wording" trigger says how to restate a response, so the skill added nothing.
- `skills/tdd/`.
  Its essentials moved into step 5 of `playbooks/bug-fix.md`, and `rules/toolchains.md` already asks for a failing regression test first.
- `skills/teach/`.
  It repeated what `playbooks/investigation.md` covers for explanations.
- `skills/blast-radius/`.
  Its proof ladder moved into the review rubric, now `references/review-rubric.md`, which every review-loop reviewer reads.
- `skills/maintain-verification-skill/`.
  It was merged into `skills/create-verification-skill/`, which was later removed too.
- `automations/benny/`, ported as `automations/issue-workflows/`,
  `skills/triage-issue-reports/`, and `skills/reproduce-and-fix-issues/`.
  They need a Slack harness and configuration that this profile does not have.
- `skills/create-formal-verification-skill/` and `skills/maintain-formal-verification-skill/`, removed in 463fae3.
  They were never used, and the one candidate project would need Java and TLA+ plus a full modeling session.
- `skills/principle-never-block-on-the-human/`.
  It restated CLAUDE.md's Authorization and ownership section, which already says to do reversible work without asking and to fix proven defects before reporting.
- `skills/principle-guard-the-context-window/`.
  It restated `references/execution.md`, which owns delegation and worker scope.
  Its two rules found nowhere else moved there, under Ordinary delegation and Worker contract.

The 2026-12 slimming removed the following. Request logs from 2026-09-18 to 2026-12-01 showed each was rarely or never used, and each cost menu or instruction text in every session.

- `skills/how/` and `skills/why/`.
  One call in 75 days. Their output shapes and evidence rules now live in `playbooks/investigation.md` steps 3 to 5.
- `skills/interrogate/`.
  Never called; review-loop is the review the user asks for. Its rubric moved to `references/review-rubric.md`.
- `skills/arena/`.
  A user-only skill that was never invoked. Architect's Phase B keeps its comparison steps for design candidates.
- `skills/swarm/`.
  Three calls in 75 days. `references/execution.md` already owns partitioned workers and coverage.
- `skills/reflect/`.
  A user-only skill that was never invoked. CLAUDE.md's retrospective trigger keeps its approval rule.
- `skills/review-comments/` and `agents/comment-reviewer.md`, ported as renames of `no-comments` and `comment-sicko`.
  One call in 75 days. CLAUDE.md's comment rules and clean-code cover comments and suppressions.
- `skills/create-verification-skill/`, with `maintain-verification-skill` merged in.
  Never called. control-ui and control-cli build the harnesses it would have generated.
- `playbooks/eval.md`, `playbooks/runtime-forensics.md`, `playbooks/trace-forensics.md`, `playbooks/visual-parity.md`, `playbooks/authoring-a-skill.md`, and `playbooks/refactoring.md`.
  Rarely read. Investigation and Perf issue cover diagnosis, author-skill covers skill work, and Feature now carries refactoring's pin-prove-revert rules. Visual-parity's baseline rules and eval's blinding rules were dropped.
- `playbooks/hillclimb.md`.
  Rarely read. Perf issue now says how to run its fix steps as a sustained loop under Autonomous run. Loops on non-performance metrics were dropped.
- `playbooks/autopilot-full.md` and `playbooks/autopilot-stack.md`.
  Rarely read; full-send and Orchestrate cover PR queues and stacks. Their withdrawal rules moved into `playbooks/orchestrate.md`.
- `playbooks/session-pickup.md`.
  Its steps moved into the Resume section of `playbooks/pause-safely.md`.

## Related projects and sources

The pstack README points to these, and some of the skills here cite them.
They are worth reading if you want to understand where this setup comes from.

- **[The pstack guide](https://github.com/cursor/plugins/tree/main/pstack/docs/guide)**
  walks through a first real task with pstack,
  from setup and prompting through verification and overnight runs.
  Parts of it carry over to this profile.
- **[benny](https://github.com/cursor/plugins/tree/main/pstack/automations/benny)**
  is pstack's automation pack.
  It triages Slack issue reports, then reproduces and fixes confirmed bugs with real UI evidence.
  This profile ported it once and later removed it, as [Removed on purpose](#removed-on-purpose) says.
- **[cursor-team-kit](https://github.com/cursor/plugins/tree/main/cursor-team-kit)**
  is the plugin that pstack expects next to it.
  pstack uses its `deslop`, `control-cli`, and `control-ui` skills.
  The kit has other skills that this profile does not use.
- **[Cursor](https://cursor.com/docs)**
  has built-in `/create-skill` and `/babysit` commands that pstack relies on.
  Here, `skills/author-skill/` and `playbooks/babysit.md` cover those jobs.
- **Writing standards** that `skills/technical-writing/` builds on:
  - [Diátaxis](https://diataxis.fr/)
  - [Google developer documentation style guide](https://developers.google.com/style)
  - [ASD-STE100 Simplified Technical English](https://www.asd-ste100.org/)
  - John R. Kohl, *The Global English Style Guide* (SAS Press)

## Sync with upstream

This profile has drifted far from pstack, so a sync is a review, not a merge.
Nothing is ported by default.
Go through the new upstream commits one at a time, oldest first, together with the user.
For each change in a commit, decide together whether it fits this profile.

1. From the profile root, clone `cursor/plugins` into a temporary directory.
   `BASE` is read from the full hash under [Base commit](#base-commit).
   Shell variables do not persist between tool calls, so note the clone path
   and set `UP` and `BASE` again at the top of each later command:

   ```bash
   BASE=$(grep -m1 -E '^[0-9a-f]{40}$' UPSTREAM.md)
   UP=$(mktemp -d)
   git clone --filter=blob:none https://github.com/cursor/plugins.git "${UP:?}"
   ```

2. List the upstream commits since the base, oldest first:

   ```bash
   git -C "${UP:?}" log --reverse --oneline "${BASE:?}"..origin/main -- pstack cursor-team-kit
   ```

3. Take the oldest commit that is left, and read its diff:

   ```bash
   git -C "${UP:?}" show <commit> -- pstack cursor-team-kit
   ```

4. Present each change in the commit to the user, one at a time. For each change, give:
   - what upstream added or changed, and why, from the commit message
   - the matching local file from [Where each file came from](#where-each-file-came-from), or that there is none, or that [Removed on purpose](#removed-on-purpose) lists it
   - how the change compares with the local version
   - a recommendation to port, adapt, or skip, with the reason

   The user decides each change.
   Do not edit any file until every change in the commit has a decision.

5. Make the accepted edits.
   When a new upstream file is ported, add it to [Where each file came from](#where-each-file-came-from).

6. Move [Base commit](#base-commit) to this commit.
   In the grouped layout (step 7), this happens once, in the final base commit.
   Update the commit in both table rows and the full hash.
   Read each plugin's version at this commit:

   ```bash
   git -C "${UP:?}" show <commit>:pstack/.cursor-plugin/plugin.json
   git -C "${UP:?}" show <commit>:cursor-team-kit/.cursor-plugin/plugin.json
   ```

7. Make one local commit for this upstream commit.
   - If anything was accepted, the commit holds the ported changes and the base update.
     Use a subject like `Sync pstack 0.15.6 (23e4138): add the benchmark checklist`.
   - If nothing was accepted, the commit holds only the base update.
     Use a subject like `Sync pstack 0.15.7 (9511e60): nothing ported`.

   In the body, list each skipped change and the reason, so a later sync does not reopen it.

   When the user chooses a grouped layout, make one commit per accepted feature instead,
   with the upstream commits it ports in the subject, such as `Sync pstack (87c8103, cf9a111): fix the plan check`.
   After them, one commit moves [Base commit](#base-commit) to the last upstream commit reviewed.
   Its body lists every upstream commit with nothing ported, and every skipped change, each with its reason.

8. Go back to step 3 with the next commit.
   In the grouped layout, step 7's commits wait until every upstream commit has a decision.
   Stop when none are left or when the user says to stop.

9. At the end of the sync, check that [Base commit](#base-commit) names the last upstream commit you reviewed,
   and that both versions match that commit's `plugin.json` files.
   If anything is off, fix it in its own commit.

10. Check the sync for contradictions, and repeat until a round comes back clean.
    - Start fresh, read-only reviewers on the sync's whole diff,
      from the commit before the first sync commit to `HEAD`.
      Split them by area:
      - CLAUDE.md, `rules/`, `references/`, `agents/`, README.md, and UPSTREAM.md
      - `playbooks/`
      - `skills/`

      Any other changed path, such as `tools/` or `hooks/`,
      goes to the closest area or gets its own reviewer.

      Each reviewer reads its area in full.
      It looks for new text that contradicts existing text, the same rule stated two ways,
      a weakened safeguard (authorization, ask-first actions, verification, or toolchain rules),
      dangling references, and terms that clash.
      It also checks new text against other new text.
    - Add one more reviewer that checks the diff itself:
      factual claims, commands, links, and the profile's writing rules.
    - The user's port and skip decisions are settled.
      Reviewers check that what landed is consistent, not whether it should have landed.
    - Fix every material finding that holds up, in one commit per round.
      Follow all of the review-loop skill's rules except its reviewer count, round cap, and squash:
      materiality, fix-on-fix chains (shrink the earlier fix, and send a second hop to the user),
      the size tripwire, and the nit batch, whose check uses one reviewer and runs before step 11.
      A fix that would change what the user decided goes to the user first.
    - Start a new round of fresh reviewers on the updated diff.
      Give them the earlier findings and the fix commits,
      so they confirm the fixes hold and don't reopen settled points.
    - Stop when a round finds no material finding to fix.
      Use this loop only for an upstream sync. Other profile changes use the review-loop skill.
      This sync loop is separate from the review-loop skill, and it has no round limit, by the user's choice,
      so the round budget in `references/execution.md` does not apply to it.

11. Squash the loop's fix commits into one commit once a round comes back clean.
    Keep other work out of the loop, so its fix commits stay in a row on top of the sync.
    Run `git reset --soft <the commit before the first fix commit>` and make one commit,
    with a subject like `Fix contradictions found by the sync review loop after the pstack 0.15.6-0.15.15 sync`.
    In the body, give the number of rounds and list what the fixes changed, grouped by area.
    Check that `git diff <the old HEAD> HEAD` is empty before you drop the old HEAD.
    The sync commits from steps 7 and 9 stay as they are.
