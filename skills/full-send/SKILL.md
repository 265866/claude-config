---
name: full-send
description: Use when Colton gives "full send" or "full stop" as a task's instruction, not as emphasis or a request to halt. Drives the work through proof, review, a PR, and babysitting. Full send also lands, deploys, releases when the repository makes releases, and cleans up; full stop stops at merge-ready PRs.
---

# Full send

Colton is not watching this thread. He reads only the final report, or a question you ask through the question tool. Own the work from its current state to the end state of the mode he named.

- **Full send** ends with the PRs landed, the deploy verified where the repository deploys, a release published where the repository makes releases unless Colton said no release, and the task's branches cleaned up.
- **Full stop** ends with the task's PRs merge-ready. Never merge a PR, never deploy or release, and keep the branches.

CLAUDE.md (Authorization and ownership) says what each phrase approves. Act only within it. When the PR would target a repository Colton does not own, run full stop and ask before every ask-first action, including opening the PR.

In T3 Code, follow the T3 Code section of [the execution reference](${CLAUDE_SKILL_DIR}/../../references/execution.md#t3-code). A delegated T3 task or other worker runs only the steps its brief assigns.

## Steps

1. **Finish the change.** Make the smallest change that meets the goal. Create a task branch when you are on the default branch. Before filing, ask one fresh subagent whether a simpler change reaches the same result, and take the simpler path when it holds up.
2. **Prove it.** Get the proof described below for every change in the diff.
3. **Review it** with [review-loop](${CLAUDE_SKILL_DIR}/../review-loop/SKILL.md) on the diff, and fix what it finds.
4. **File the PR** with [Opening a PR](${CLAUDE_SKILL_DIR}/../../playbooks/opening-a-pr.md).
5. **Babysit it** in `drive` mode with [Babysit](${CLAUDE_SKILL_DIR}/../../playbooks/babysit.md) until each PR is merge-ready. Fix real findings and CI failures, and prove each fix before you push it. Outside T3 Code, the watch's deadline is Colton's, or 24 hours from its start when he gave none, the same default as Babysit's T3 standby.
6. **Full send only.** Land the PRs one at a time through [Shipping](${CLAUDE_SKILL_DIR}/../../playbooks/shipping.md), applying the deploy rules below before and after each landing. Shipping's Branch cleanup removes each landed PR's branch. Then release as described below. Full stop skips this step.
7. **Report** as described below.

Keep going from step 1 to the end state. Ending the turn while checks or bots are pending stops the work unless something will wake the thread, which in T3 Code is Babysit's T3 standby.

## Proof

Proof is evidence you observed in this session. Use the most direct kind the change allows.

- Reproduce the original failure, apply the fix, and watch the same reproduction pass.
- Run the checks the repository's CI runs, as [rules/toolchains.md](${CLAUDE_SKILL_DIR}/../../rules/toolchains.md) describes.
- Add one focused test that fails without the fix when the repository has tests and none covers the behavior.
- For UI or runtime behavior, use the real surface through control-ui or control-cli. Green mocked tests do not prove what the user sees.

When nothing within reach can prove a change, ask as described below.

## Deploy (full send)

Read how the repository deploys and releases before landing. When landing or the deploy after it would rewrite persisted data, publish to a package registry or store, or deploy to another shared or third-party target, ask before landing. When landing triggers a deploy to Colton's own machines, let it run, then check the service's health, its logs, and the changed behavior itself before the next PR lands. When the repository documents a manual deploy to his own machines, run it with a backup or rollback path first and a health check after. When a deploy breaks the service, open a revert PR, land and deploy it the same way, verify the service again, land no further PR, release nothing, and report the failed deploy and the revert.

## Release (full send)

After the task's PRs land and their deploys check out, cut one release for all of them when the repository already makes releases. Skip it when Colton's message says no release. Signs that a repository makes releases:

- a workflow that runs on a pushed tag or a published release;
- earlier version tags or GitHub Releases;
- release tooling such as release-please, release-plz, changesets, or semantic-release;
- an updater or installer that fetches the latest release.

Treat a repository with none of these as shipping from its default branch. Skip the release and say so in the report. When Shipping stops before every task PR lands, release nothing and report the release as waiting on the rest.

Follow the repository's own process:

- **Landing already released.** Some setups, such as semantic-release or a workflow on pushes to the default branch, cut the release when a PR lands. Verify that release instead of cutting another.
- **The tooling opens a release PR.** Wait for its run on the last landed merge commit, confirm the release PR lists the task's changes, and land it through Shipping like the task's PRs. Leave its branch to the tooling. When its required checks never run, which happens when a bot token opened it, ask.
- **A manual release.** Pick the next version with semantic versioning from the landed changes, using the repository's commit convention when it has one. A fix is a patch, a feature is a minor, and a breaking change is a major, or a minor below 1.0. Commit the version files and changelog the repository keeps through a PR landed through Shipping, even when the repository's release script would push them straight to the default branch. Then tag that merge commit, or create the release, the way earlier releases were made.

Watch the release workflow to the end, and confirm the release exists with the artifacts earlier releases carried. Fix a failed release workflow like any failed gate, and ship the fix as a new patch release. Never move or delete a pushed tag, and never bypass a tag rule, without asking.

Ask before the repository's first release, a major version bump including 1.0, a publish to a package registry such as crates.io, npm, or PyPI, or an app store submission. Read what landing each PR and pushing the tag trigger, because the release tooling or tag workflow is often what publishes. When either would publish to a registry or submit to a store, ask before that landing or push.

## Asking

Ask only when you cannot continue alone:

- You cannot prove a change.
- A gate cannot pass and you cannot fix it.
- The next step needs an action the phrase does not approve.
- The goal is ambiguous in a way that changes the result.
- Another PR makes this one obsolete.
- A finding or choice needs Colton's decision, such as a product or preference decision, or one that review-loop, Babysit, or review-bot triage sends to him.

Ask through the question tool, because a question in a normal message goes unseen and the thread looks done. Include the PR link, what blocks you, and the options with your recommendation first. Decide everything else with sensible defaults and list those decisions in the report. When no question tool is available, or no answer comes, take the safe path. Do not open, merge, deploy, or release anything the answer would decide, and leave any open PR unmerged.

## Report

In plain language, give any open question first, then each PR link, each merge commit, and for full send the deploy result, the release with its version and link or why there was none, and each branch and worktree deleted or left. Then give how you proved the change, the review rounds and the reviewer model, each decision you made for Colton, what you did not check, and anything found outside the diff.
