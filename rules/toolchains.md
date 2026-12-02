# Toolchains and verification

Use the project's configured commands and established stack first. Add a dependency or tool to a project, its manifests, or its lockfile when the task needs it, and report it. Install throwaway tooling used only to build, test, or inspect the work (for example a portable toolchain, a browser driver, or a harness library) into a fresh temporary directory outside the project and remove it when the task no longer needs it; on a remote machine, use that machine's temporary directory. A package manager's normal download cache, and ephemeral runners such as `uvx` or `bunx`, count as throwaway use; leave the shared download cache in place rather than cleaning it at task end. Report what you installed and removed. System-wide or user-profile installs, such as OS package-manager installs, global package or tool installs, global binaries, or shell profile changes, are allowed when the task needs them; report each one by name with what it changed. Do not change versions or lockfiles unless dependencies, package metadata, toolchain requirements, or the requested release require it.

## Installs and environment changes

The agent's shell cannot answer a password prompt, a UAC dialog, or a confirmation question. Run every install non-interactively, and treat a prompt or an elevation failure as missing access rather than retrying or asking for a password. Prefer a user-scope install to a machine-wide one. Preview first where the package manager can, report what the preview shows, and ask first when it would upgrade or remove other packages, because the old versions cannot be restored. Read references/installs.md before an install and use its exact per-OS preview and install commands.

Prefer calling a new tool by its absolute path over changing PATH or a shell profile. A PATH or profile change does not reach the current session, so call the tool by its absolute path for the rest of the task either way. When a persistent change is needed, save the old value first and follow references/installs.md.

Git commands that may need credentials run with `GIT_TERMINAL_PROMPT=0 GIT_ASKPASS= SSH_ASKPASS= GCM_INTERACTIVE=false`, plus the batch-mode `GIT_SSH_COMMAND` that references/installs.md (Git without prompts) builds. A missing credential then fails instead of opening a sign-in window or askpass dialog. Treat that failure as missing access.

## JavaScript and TypeScript

Never use npm or yarn. Use pnpm when the project has pnpm-lock.yaml, pnpm-workspace.yaml or a pnpm packageManager entry; otherwise use Bun. Prefer precise types, generics, or unknown with narrowing to any. Keep an unavoidable any narrow with a one-line reason.

When dependency inputs changed, update the lockfile with the package manager selected above and verify a frozen install. If the project has an npm or yarn lockfile, stop and ask before installing or changing dependencies, rather than switching managers or leaving a lockfile stale. Run both typecheck and build when configured, the formatter check, every configured lint/static-analysis script, and relevant tests including integration/end-to-end checks when the boundary warrants them. Recheck formatting after formatter writes. Do not leave unrelated lockfile churn.

## Python

uv is the Python executor. Use uv run, uvx, uv add/remove or uv pip as appropriate; do not invoke Python directly or create manual virtual environments. Run uv sync --locked or uv lock --check, the configured formatter check, lint, configured type checker and relevant pytest suite. Add an absent check tool like any other dependency when the task needs that check. Never invent a passing result.

## Go

Use explicit error returns, context propagation and structured resource lifetimes. Never discard a real error or silence it with a broad suppression. Install gofumpt, golangci-lint and govulncheck if missing with `go install mvdan.cc/gofumpt@latest`, `go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@latest`, and `go install golang.org/x/vuln/cmd/govulncheck@latest`. They land in `$(go env GOBIN)`, or `$(go env GOPATH)/bin` when GOBIN is empty. When that directory is not on PATH, call the tool by its full path there. These are user-profile installs, not throwaway tooling; leave them installed and report each one by name.

Before committing, run in order: `go build ./...`; `gofumpt -l -w .` followed by `gofumpt -l .` expecting no output; `go mod tidy -diff` expecting no output (Go 1.23 and later; on an older toolchain, stage `go.mod` and any `go.sum`, then run `go mod tidy` followed by `git diff --exit-code -- go.mod go.sum`); `go vet ./...`; `golangci-lint run`; `go test -race -cover ./...`; `govulncheck ./...`. `-race` needs race-detector support for the GOOS/GOARCH pair, and cgo with a C compiler everywhere except macOS, which has not needed them since Go 1.20. When any is missing, which is common on Windows, run `go test -cover ./...`, report `-race` as not run, and run it in WSL or CI when either is available. Report each result and fix real failures without weakening checks.

## Rust

Encode invariants in types, borrow when ownership is unnecessary, avoid needless allocation/copying, and return contextual Result errors for recoverable failures. Do not panic on user-controlled input or I/O. Add rustfmt and clippy with rustup component add if missing. These are user-profile installs, not throwaway tooling; leave them installed and report each one by name. When creating a Rust project or its CI and release automation, read `skills/rust-best-practices/references/project-setup.md`, because the rust-best-practices skill loads only after a `.rs`, `Cargo.toml`, or `rust-toolchain` file is read.

Use the repository's feature matrix, otherwise --all-features. Run cargo fmt --all -- --check; cargo check --all-targets --all-features; cargo clippy --all-targets --all-features -- -D warnings; cargo test --all-targets --all-features; and, when the crate has a library target, cargo test --doc --all-features, because --all-targets does not run doctests. A heavy workspace may use a contained crate test when that scope is justified. Update Cargo.lock only for dependency or feature metadata changes.

## Behavior and review

Meaningful code changes need happy-path, edge and regression/boundary assertions. Prefer a failing regression test before a bug fix. Existing behavior tests can cover a purely mechanical change; state what ran. Test against the real dependency. Add a mock, fake, simulator, clock substitute or network stand-in only when the real one cannot run in the test, and report it with that reason. Integration-test a real dependency when it runs cheaply.

Run the narrow behavior check first, then configured build/lint/format gates, then fresh-context review. Review coverage-first, including uncertain and low-severity findings with confidence. Fix real findings and re-check the affected area. Read-only investigations do not authorize code edits. A one-line change, formatting correction or narrow rename can be verified directly without a separate review.

For UI changes, run the real surface when feasible and save screenshots when visual correctness matters. Type checks and unit tests do not establish visual correctness. Do not add a speculative performance benchmark; measure a concrete hot path, requirement or unresolved trade-off.

Keep artifacts and logs for meaningful evidence, not padding. Never claim a command passed without its output. A missing tool, integration, authorization or failed check is a stated constraint, not a reason to weaken the gate. Marking a failing check non-blocking or allowed to fail weakens it, even when the cause is upstream.
