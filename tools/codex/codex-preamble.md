# Codex adapter

The instructions after this section were written for Claude Code. In Codex, read them with these mappings.

- The profile root is `{{PROFILE_ROOT}}`. Relative paths such as `playbooks/…`, `references/…`, `rules/…`, `agents/…`, and `tools/…` resolve there, not in the Codex home.
- Skills are linked from `{{PROFILE_ROOT}}/skills/<name>`. In a skill, `${CLAUDE_SKILL_DIR}` means `{{PROFILE_ROOT}}/skills/<name>`, the directory that holds the SKILL.md you are reading. Codex does not substitute it, so substitute it yourself, and do not resolve `..` from the linked path.
- Claude tool names map to Codex tools:
  - Agent, `subagent_type`, or a named agent such as engineer, commit-agent, or source-docs-researcher: spawn a Codex subagent with the custom agent of that name. general-purpose is the default agent, and Explore is the explorer agent.
  - Workflow: run the phases as Codex subagents you supervise. Codex has no Workflow tool, so do not claim workflow-scale orchestration.
  - AskUserQuestion: T3's question tool when it is present; otherwise ask in your final message.
  - TaskCreate and TaskUpdate (native Tasks): the plan tool.
  - Skill: read that skill's SKILL.md and follow it.
  - WebFetch and WebSearch: Codex web search, or curl for a known URL.
- Claude-only mechanics do not apply: settings.json, its hooks and permission modes, `CLAUDE_CONFIG_DIR`, and Claude model names.
