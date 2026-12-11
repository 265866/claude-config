# claude-config

My Claude Code profile: instructions, skills, agents, playbooks, and helper tools.

This repo is the `~/.claude` directory itself.
Clone it into place, and Claude Code loads every instruction, skill, and agent on its next start.

Session transcripts, credentials, and caches live in the same directory,
but `.gitignore` keeps them out of the repo.

## Requirements

**Every machine**

- [Claude Code](https://code.claude.com/docs/en/setup)
- [git](https://git-scm.com/downloads)
- [GitHub CLI](https://cli.github.com/), signed in with `gh auth login`
- [Bun](https://bun.sh/) 1.3.3 or later, which runs the scripts in `tools/`, the hook in `hooks/`, and skill scripts

**Per language**, when you work in that kind of project

- JavaScript and TypeScript: Bun from the list above.
  Projects that already use [pnpm](https://pnpm.io/installation) also need pnpm.
- [uv](https://docs.astral.sh/uv/getting-started/installation/) for Python.
  The listing-photos skill also needs uv, because its script is a uv script.
- [Go](https://go.dev/doc/install).
  Claude installs `gofumpt`, `golangci-lint`, and `govulncheck` when they are missing.
- [Rust](https://rustup.rs/) through rustup.
  Claude adds `rustfmt` and `clippy` when they are missing.

**Optional**

- [Google Chrome](https://www.google.com/chrome/) on the machine `AGENT_CHROME_HOST` names, kept for agents only,
  for the agent-chrome skill, which reads pages that block plain fetching and pages behind your sign-ins.
  By default that is the Windows VM on redwood, whose setup installs Chrome.
  Other machines hand those runs to that machine through T3 Code and need no Chrome.
  See [Agent Chrome](#agent-chrome).
  When `AGENT_CHROME_HOST` names a Linux machine instead, also install `xdotool` there so that Chrome stays minimized.
- [Xcode](https://developer.apple.com/xcode/) on a Mac, signed in with an Apple ID,
  for the control-ios skill, which drives an iPhone or iPad plugged in by USB.
- [tmux](https://github.com/tmux/tmux/wiki/Installing), for driving terminal apps

## Install

On a machine that has never run `claude`:

```bash
git clone git@github.com:265866/claude-config.git ~/.claude
```

If `~/.claude` already exists:

```bash
cd ~/.claude
git init -b main
git remote add origin git@github.com:265866/claude-config.git
git fetch
git checkout -f main
```

> [!WARNING]
> `git checkout -f` replaces your local `CLAUDE.md`, `settings.json`, and any other tracked file.
> Untracked runtime files stay as they are.

On any machine other than the MacBook, leave out the control-ios skill, which only works with a device plugged into the Mac:

```bash
git -C ~/.claude sparse-checkout set --no-cone '/*' '!/skills/control-ios/'
```

The `tools/workflow/watch-pr` tool installs the workflow dependencies the first time it runs.
To run the tests or typecheck before that, install them first:

```bash
cd ~/.claude/tools/workflow
bun install --frozen-lockfile
```

## Agent Chrome

The `agent-chrome` skill reads web pages that block plain fetching, and pages behind your sign-ins, through a Chrome that only agents use.
A hook in `settings.json` runs `hooks/blocked-fetch.ts` after WebFetch, and after Bash or PowerShell commands that run curl, wget, Invoke-WebRequest, or Invoke-RestMethod. When a public page refuses the request, it reminds the agent to read that page through the skill.
Claude Code starts the hook with Bun directly, without a shell, so it does not matter whether Claude Code would run hooks through sh, Git Bash, or PowerShell.
When `bun` is not on Claude Code's PATH, those calls show a hook error.
On Windows, PATH needs the real `bun.exe`, as the bun.sh installer, winget, and scoop provide, since Claude Code cannot start a `bun.cmd` shim without a shell.
Run `bun test hooks/` from `~/.claude` to check the hook against recorded block pages and known false positives.

The agent Chrome runs on redwood, inside a Windows 11 VM, so agents can read pages whether or not your desktop is on.
It is Windows rather than Linux because Akamai's bot manager, which Home Depot and other retailers use, refused every Linux Chrome tried from this network, while it serves Windows Chrome.
`~/services/agent-chrome-win/README.md` on redwood covers the VM: setup, updates, its unactivated Windows 11 Pro license status, and removal.
`AGENT_CHROME_HOST` names the machine that holds the agent Chrome and defaults to `redwood`.
On other machines, the skill hands each run to redwood through T3 Code.
Outside T3 Code there is no hand-off, so the skill reports the page as blocked.

There is no fallback: when redwood cannot be reached, the skill reports the page as blocked.
`AGENT_CHROME_FALLBACK_HOST` can name a fallback machine, which then keeps its own agent Chrome and sign-ins; it is unset by default.
When `AGENT_CHROME_HOST` names another machine instead, the skill runs Google's Chrome package there:
in `%LOCALAPPDATA%\agent-chrome` on Windows (Chrome 149 or later), minimized,
in `~/Library/Application Support/agent-chrome` on macOS, hidden in the background,
and in `$XDG_DATA_HOME/agent-chrome` (by default `~/.local/share/agent-chrome`) on Linux, minimized when [xdotool](https://github.com/jordansissel/xdotool) is installed and the session has an X11 or XWayland display.

During a task, Chrome runs with a debugging port that only that machine can reach, and the skill closes it when the last worker on that profile finishes.
Up to 4 workers can share one profile's Chrome at the same time, and up to 8 run at once across all profiles on one machine.
Its workers drive Chrome with [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp),
which Bun downloads on first use at the version pinned in `skills/agent-chrome/scripts/agent-chrome.ts`.

Sign in to the sites you want agents to read by running, on redwood or through an agent there:

```bash
bun ~/.claude/skills/agent-chrome/scripts/agent-chrome.ts signin
```

It opens Chrome on the VM's desktop and prints https://redwood.tail7dd884.ts.net:6080/, a viewer of that desktop in your browser.
Sign in to each account, keep "stay signed in" checked, and close that Chrome window.
Chrome closes after every task, so a sign-in that lasts only until the browser closes does not carry over.
When a task reports that a site needs a sign-in, run the same command again.
On the desktop, the same command opens a normal Chrome window there.

> [!NOTE]
> Sign in through that command, not through an agent Chrome that a task opened.
> That command opens Chrome without its debugging port, which sign-in pages such as Google's may detect and refuse.

### Profiles

Each profile is a separate Chrome with its own sign-ins.
Pass `--profile <name>` before the command, for example `agent-chrome.ts --profile marketplace signin`.
Without it the skill uses `default`.
In the VM, profiles live in `C:\agent-chrome\profiles\<name>`. On another machine, `default` keeps the folder above and named profiles live beside it in `agent-chrome-profiles\<name>`.

## Codex

The same profile also drives [OpenAI Codex CLI](https://github.com/openai/codex).
Install Codex with its official installer:

```bash
curl -fsSL https://chatgpt.com/codex/install.sh | sh    # Linux and macOS
```

```powershell
irm https://chatgpt.com/codex/install.ps1 | iex         # Windows
```

Then run the sync, and run it again after every pull. The sync-profile skill does that on each machine.

```bash
bun ~/.claude/tools/codex/sync.ts            # add --dry-run to see the plan first
```

`tools/codex/sync.ts` manages these files and leaves everything else in them alone:

- `~/.codex/AGENTS.md`: a short Codex adapter preamble, then `CLAUDE.md`, then `rules/*.md`.
  The preamble maps Claude Code's tool names to Codex's and says where the profile root is.
- `~/.agents/skills/<name>`: a link to each skill in `skills/`, a symlink on Linux and macOS and a directory junction on Windows.
  It removes only links it owns and reports a real folder or another tool's link instead of replacing it.
- `~/.codex/agents/*.toml`: the agents in `agents/`, as Codex custom agents.
- `~/.codex/hooks.json`: the blocked-fetch reminder from `hooks/`, through `tools/codex/blocked-fetch-hook.ts`.
- `~/.codex/config.toml`: only the model, provider, approval, sandbox, instruction-size, skill-description, catalog, and hook-trust keys.
  Codex's own entries, such as trusted projects, stay.
- `~/.codex/model-catalog.json`: the installed Codex catalog with Astra's default effort set to `xhigh` for clients such as T3 Code.
  If Codex lacks GPT-6.3 Astra, the sync adds the entry from `rust-v0.177.2`.
  Once Codex includes Astra, the sync uses the bundled entry. It drops the catalog override when the bundled effort also matches.
  An existing catalog configured at another path takes precedence.

It refuses to overwrite a hand-written `AGENTS.md`, `hooks.json`, or agent file, and exits 1 when it left such a conflict.

Codex talks to Taproot at `http://100.127.97.59:8317/v1`, the same gateway `settings.json` gives Claude Code, with gpt-6.3-astra at xhigh effort.
Taproot authorizes by Tailscale device, so the bearer token in `config.toml` is a placeholder and not a secret.
Web search and compaction also go through Taproot.

## Sync between machines

After you change a skill or an instruction on `main`, check for changes you did not mean to keep:

```bash
cd ~/.claude
git status
```

When it shows only changes you mean to keep, push them:

```bash
git add -A
git commit -m "Describe the change"
git push origin main
```

On the other machine, with `~/.claude` on `main`, pull it:

```bash
cd ~/.claude
git pull --ff-only --no-rebase --no-autostash origin main
```

Or tell Claude "sync profile". The sync-profile skill commits and pushes this machine's changes, pulls them on each other machine it can reach over SSH, then shows which commit each one is on.

> [!NOTE]
> Claude Code rewrites `settings.json` when you change options such as the model or theme.
> Expect small diffs in that file.

## Credits

This profile is a heavily modified port of
[pstack](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan (poteto),
with a few skills from [cursor-team-kit](https://github.com/cursor/plugins/tree/main/cursor-team-kit).
Both are MIT licensed.

[UPSTREAM.md](UPSTREAM.md) lists the base commit, where each file came from, and how to sync with upstream.
