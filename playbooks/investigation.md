### Investigation

**You own the answer. Plan, route, write.**

Investigation requests are read-only. They produce a cited explanation or a recommendation, not a code change.

1. Classify the question. A mechanics question asks how something works, where it lives, or which layer owns it. A rationale question asks why the code has its shape, why a choice was made, or what caused a regression. A decision question picks between alternatives. For version-specific behavior of an external package, SDK, CLI, or API, use the **source-docs-researcher** agent.
2. Choose execution through [the execution reference](../references/execution.md). Direct tools or a few explorers fit a narrow question. A substantial partitioned audit or source investigation can use native independent batches followed by verification and synthesis. Define the coverage boundary and retain unresolved or missing evidence as gaps; read-only work does not mean coordination is unnecessary.
3. For mechanics, trace the code from the trigger through the data flow to where state lives, and cite files and functions for each claim. Naming a file is not tracing. When a broad question splits into independent subsystem slices, give each slice its own read-only explorer, account for every slice, and settle contradictions by reading the code. Instrumentation that changes process state is allowed only on a process you launched or an isolated reproduction; report the exact probe. The user's running app, a shared dev environment, or production needs the user's approval first. Never relax Linux `kernel.yama.ptrace_scope` or macOS System Integrity Protection.
4. For rationale, anchor on the code first. Blame the target lines, read bounded file history, and find the PR behind each substantive commit (`gh api repos/<owner>/<repo>/commits/<commit>/pulls --jq '.[].number'`) and its discussion (`gh pr view <number> --json title,body,comments,reviews,closingIssuesReferences`). Reach for issues, design docs, team chat, observability, error tracking, or analytics only when the question needs that evidence and the access already exists. Record empty searches and unavailable sources as gaps. Offer, rather than start, a remote analysis that others can see or that uses quota. Trace back past the latest commit, because the current shape is often an accretion of earlier decisions.
5. Write each part of the answer in its own shape, and drop sections that do not apply.
   - Mechanics: Overview, Key Concepts, How It Works, Where Things Live, Gotchas. Write for a senior engineer who needs a working mental model, not annotated source. Use a diagram when several components or stages interact.
   - Rationale: evidence with citations, inference labeled as inference, competing hypotheses, unknowns, and Sources Consulted, including searches that came back empty. Tie each conclusion's confidence to its evidence: an author's own written reason, converging indirect evidence, or your inference. When the question precedes a change, end with Preserve, Change, Avoid, and Risk constraints for planning it.
   - Decision: a recommendation with a tradeoffs table.
6. Apply the **edit-prose** skill to the reply.

Use `architect` for an unresolved consequential design question, even when the deliverable is a read-only recommendation. No PR or babysit. Implement only when requested; route authorized implementation to its matching playbook in CLAUDE.md's Playbooks table (such as Bug fix, Feature, or Perf issue).

**Reply:** the investigation output. For "are we sure?" answers, include your real judgment with reasons. If the premise is wrong, say so and push back. A recommendation is a judgment, not a validation, so agreement is not the default.
