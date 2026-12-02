---
name: control-cli
description: Build or adapt a local harness to drive, inspect, and profile an interactive CLI or TUI without external services. Use for CLI UX checks, startup regressions, memory leaks, hangs, prompt flows, or terminal demos.
---

# Control CLI

Exercise an interactive CLI through a repeatable local harness instead of poking at it by hand. Reuse the repo's own test or demo harness first. On Windows, use an existing ConPTY or repository terminal harness, because the tmux and Python examples below need Unix.

## Harness loop

1. Identify the command under test and the smallest reproducible workspace.
2. Look for existing harnesses: package scripts, e2e tests, demo recorders, expect scripts, or PTY helpers.
3. If none exists, launch the CLI in an isolated terminal session with deterministic env vars.
4. Capture the screen before interacting.
5. Send one action at a time: text, Enter, arrows, Escape, Ctrl-C, or resize.
6. Wait for a concrete screen pattern with a timeout before the next action. If you must sleep, explain why.
7. Save the transcript and any profile artifacts.
8. Kill the session cleanly.

## Harness options

- Repo-native harness: prefer checked-in scripts, because they know the app's startup, env, and prompts.
- `tmux`: managed sessions, `capture-pane`, `send-keys`, attach and detach.
- PTY probe: use an existing Bun, Node, or Expect terminal library or harness. Run Python helpers through uv. Bun's built-in `Bun.spawn(cmd, { terminal: { cols, rows, data } })` provides a PTY without a dependency on macOS and Linux, and on Windows through ConPTY as of Bun 1.4.2. Bun 1.3's types document it as POSIX only, so check `bun --version` on Windows. Prefer it before adding node-pty.
- Runtime inspector: the Node or Bun inspector for CPU profiles, heap snapshots, and live evaluation.
- Terminal recorder: repo-local demo tools or asciinema-compatible tools, when the user asks for a demo.

## tmux harness

```bash
SESSION="cli-harness-$(date +%s)"
trap 'tmux capture-pane -pt "$SESSION" 2>/dev/null; tmux kill-session -t "$SESSION" 2>/dev/null' EXIT
wait_for() {
  for _ in $(seq 1 100); do
    tmux capture-pane -pJt "$SESSION" 2>/dev/null | grep -qF -- "\$1" && return 0
    tmux has-session -t "$SESSION" 2>/dev/null || return 1
    sleep 0.1
  done
  return 1
}
tmux new-session -d -s "$SESSION" -- <command-under-test>
wait_for '<ready prompt>' || { echo "CLI never became ready" >&2; exit 1; }
tmux capture-pane -pt "$SESSION"
tmux send-keys -t "$SESSION" "help" Enter
wait_for '<help marker>' || { echo "help output never appeared" >&2; exit 1; }
```

The exit trap captures the final screen and kills the session on success or failure. Run the whole harness in one script or Bash call, and append any extra cleanup to this trap rather than setting a new `EXIT` trap.

Markers match as literal text against the visible screen, so pick ones that cannot match startup output or the echoed input. `-J` joins lines the terminal wrapped and keeps trailing spaces. A CLI that breaks its own lines at the pane width, as most TUIs do, still splits them, so keep markers for those within one screen line.

For Node CLIs, start the session with the inspector on, read the inspector URL from the screen, and attach Chrome DevTools-compatible tooling if profiling is needed:

```bash
tmux new-session -d -s "$SESSION" -- env NODE_OPTIONS="--inspect=127.0.0.1:0" <node-cli-command>
```

## Python PTY harness

Save the example in a fresh OS temporary directory. From there, run `uv run --offline --no-python-downloads --no-project harness.py > transcript.log 2>&1` with an installed interpreter, and confirm `transcript.log` survives cleanup. Adapt the command and the markers, and choose a help marker that cannot match startup output or the echoed input. Longer inputs need bounded writes in an existing harness. The cleanup supervises only the direct child, so a CLI that launches descendants needs its existing process-tree harness.

```python
import errno
import os
import pty
import select
import signal
import subprocess
import time
from contextlib import ExitStack

transcript = bytearray()
proc = None
with ExitStack() as fds:
    master_fd, slave_fd = pty.openpty()
    fds.callback(os.close, master_fd)
    fds.callback(lambda: os.close(slave_fd) if slave_fd is not None else None)
    try:
        proc = subprocess.Popen(
            ["<command>", "<arg>"],
            stdin=slave_fd,
            stdout=slave_fd,
            stderr=slave_fd,
            close_fds=True,
        )
        os.close(slave_fd)
        slave_fd = None

        def wait_for(pattern, phase, timeout):
            start = len(transcript)
            deadline = time.monotonic() + timeout
            while pattern not in transcript[start:]:
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    raise TimeoutError(f"Timed out waiting for {phase}")
                ready, _, _ = select.select([master_fd], [], [], min(0.1, remaining))
                if ready:
                    try:
                        chunk = os.read(master_fd, 4096)
                    except OSError as exc:
                        if exc.errno != errno.EIO:
                            raise
                        chunk = b""  # Linux PTYs can report EOF as EIO.
                    if chunk:
                        transcript.extend(chunk)
                        continue
                code = proc.poll()
                if code is not None:
                    raise ChildProcessError(f"Child exited with {code} before {phase}")
                if ready:
                    raise EOFError(f"PTY EOF before {phase}")
            code = proc.poll()
            if code not in (None, 0):
                raise ChildProcessError(f"Child exited with {code} after {phase}")

        wait_for(b"<ready text>", "readiness", 30)
        code = proc.poll()
        if code is not None:
            raise ChildProcessError(f"Child exited with {code} before help input")
        os.write(master_fd, b"help\n")
        wait_for(b"<expected help text>", "help output", 10)
    finally:
        try:
            if proc is not None:
                accepted_codes = {0}
                if proc.poll() is None:
                    proc.terminate()
                    accepted_codes.add(-signal.SIGTERM)
                try:
                    code = proc.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    accepted_codes.add(-signal.SIGKILL)
                    code = proc.wait(timeout=3)
                if code not in accepted_codes:
                    raise ChildProcessError(f"Child exited with unexpected status {code}")
        finally:
            print(transcript.decode(errors="replace"))
```

If the CLI needs richer terminal control, use `pty.fork()` or an existing PTY library.

## Profiling

Profiles explain where time goes. Take a reported before or after number from untraced runs, and vet it with the **benchmark-checklist** skill.

- Startup regression: capture baseline and treatment startup timings on the same machine, env, and command.
- Slow operation: start a CPU profile, perform the operation, stop the profile, and compare the top self-time functions.
- Memory leak: force GC if available, take a heap snapshot, repeat the operation, force GC again, and take another snapshot.
- Hang: capture the screen, active handles and resources, and a stack or CPU sample before interrupting.

## Guardrails

- Never type credentials or destructive commands into the session.
- Adapt commands to the current repo's scripts and runtime. Do not copy paths from another repository.
- Supervise a background session with a ready or output timeout and a completion check.
- Clean up only the terminal sessions, scratch directories, and inspector processes this run started. Keep transcripts and requested demo evidence at a named path, and confirm they survive cleanup.
