---
name: author-skill
description: Create or revise a Claude Code skill with native metadata, focused instructions, resources, and behavioral validation. Use for skill authoring or description tuning, not profile setup or automatic memory capture.
---

# Author a skill

Write the smallest instruction set that changes the agent's decisions for the task. Assume it already knows ordinary engineering. A skill must not imply permission for the ask-first actions in CLAUDE.md or for unrelated profile edits.

1. Check existing skills and repository conventions first. Update the existing skill when it already covers the workflow. Add no abstraction or file without a concrete use.
2. Put a project skill in a lowercase-hyphen folder under the project's `.claude/skills/`. Use the active profile's `skills/` only when the user asked for a personal skill.
3. Write SKILL.md with YAML frontmatter holding `name`, equal to the folder, and one `description` scalar. Add native optional fields only when needed: `when_to_use`, `arguments`, `argument-hint`, `disallowed-tools`, `background`, `shell`, `allowed-tools`, `disable-model-invocation`, `user-invocable`, `context`, `agent`, `model`, `effort`, `hooks`, `paths`. Never invent fields or copy another harness's metadata. Omit `model` and `effort` unless the user asks, so the profile's model and effort ceiling applies.
4. Keep SKILL.md to what every call needs. Put worker prompt templates and long conditional procedures or schemas in `references/`, repeated deterministic work in `scripts/`, and output templates in `assets/`. Link each resource from where it is used and say when to read it. Delete placeholders, setup guides, and orphaned files.
5. Use `${CLAUDE_SKILL_DIR}` for bundled paths in SKILL.md. It does not expand in referenced files or CLAUDE.md, so resolve paths before handing them to workers. Let the coordinator choose execution through [execution guidance](${CLAUDE_SKILL_DIR}/../../references/execution.md), and leave runtime mechanics to it. A worker prompt bounds the assignment and forbids rerouting or relaunching the enclosing procedure.
6. When the workflow crosses a real boundary, test a realistic happy path, an edge case, and the regression that matters. A regex that restates the skill's wording does not prove behavior. Give a complex skill a fresh-context evaluation that sees only the skill and raw task artifacts, with its outputs in a temporary directory.
7. Before calling it done, check that the frontmatter parses as YAML, `name` matches the folder, every field is native metadata, and every linked file exists. Run the repository's skill validator if it has one, and run any changed scripts.

A discoverable skill is selected automatically. Add `disable-model-invocation: true` only when the user wants explicit-only invocation. `user-invocable: false` hides a helper from the slash-command menu, which is a separate choice.

## Keep it short

Run final instructions through the edit-prose skill.

- Write the description in one or two sentences: what the skill does, then when to use it. Keep trigger phrases and exclusions.
- Skip the preamble, and skip any "When to use" list that repeats the description.
- State each rule once, as a plain imperative. Give the reason in a clause only when it is not obvious.
- Do not restate CLAUDE.md or rules/toolchains.md. Add only the skill-specific command or detail.

BAD: `description: This skill helps you comprehensively manage the release process, ensuring quality at every stage. Use it whenever releases might be relevant.`

GOOD: `description: Bump the version, tag the release, and publish its notes. Use when the user asks to release or ship a version.`

Report the skill path, the requests it handles, its resources, and the validation evidence. Do not self-install integrations, schedule jobs, or collect unrelated transcripts.
