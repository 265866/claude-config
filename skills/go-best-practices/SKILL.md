---
name: go-best-practices
description: Go best practices. Use when reading or editing any .go file.
paths: ["**/*.go"]
---

# Go best practices

Apply [Type System Discipline](${CLAUDE_SKILL_DIR}/../../references/principles/type-system-discipline.md) first.

Check the `go` directive in go.mod before using version-gated APIs. `errors.Join` needs Go 1.20, and `slices`, `maps`, `cmp`, and `log/slog` need 1.21, but many of their functions are newer (`slices.Concat` and `cmp.Or` need 1.22; iterator helpers such as `maps.Keys` and `slices.Sorted` need 1.23). Below the floor, use `golang.org/x/exp` only when the module already depends on it, otherwise write the small helper. Without `log/slog`, keep the module's existing logger.

| Rule | Summary |
|------|---------|
| Illegal states unrepresentable | Unexported fields plus a validating constructor when invariants exist; small defined types over raw strings and ints. Validate once at creation. |
| Enums | Defined type + `iota` constants, zero value reserved for invalid unless zero is a real default. `switch` isn't exhaustive; make default arms fail loudly. |
| Consumer-side interfaces | Accept interfaces, return concrete types. Define the interface in the consuming package, sized to what it calls. No producer-side interfaces "for mocking". |
| Error wrapping | `%w` keeps the chain for `errors.Is`/`As`; `%v` severs it at trust boundaries. Terse lowercase context, no "failed to" cascades. Sentinel `ErrX` for identity, typed `XError` for data. Never return a typed nil as `error`. |
| Useful zero values | Make the zero value ready to use (`var mu sync.Mutex`, lazy map init inside methods); add a constructor only for an invariant. Never copy a struct holding a mutex. |
| Goroutine lifetimes | Every goroutine has a known exit and someone who waits. `errgroup.WithContext` + `SetLimit` for fan-out; no fire-and-forget. In modules declaring go 1.22+, loop vars are per-iteration: no `x := x` copies. |
| Channel ownership | The writing goroutine creates and closes the channel; receivers `range` and cancel or drain if they stop early. Return `<-chan T` to encode ownership. Unbuffered or size 1 unless measured otherwise. |
| Context discipline | `ctx context.Context` is the first parameter, never a struct field. `defer cancel()` on every derived context. Values carry request-scoped cross-cutting data (trace id, principal), never ordinary parameters. |
| Generics restraint | Type parameters only when identical bodies differ only by type. If the body just calls methods, use an interface. Check `slices`, `maps`, `cmp` before writing your own. |
| Aliasing | Slices are headers over shared memory; maps are pointers to it. Clone at ownership boundaries; `append` on a subslice can overwrite the parent. |
| Options ladder | Plain args, then a config struct, then functional options. Escalate to a config struct for several optional knobs with usable defaults; to functional options only when most callers pass none and the list is long or growing, or when an option can fail. |
| defer cleanup | `defer` the release immediately after a successful acquire. Writers capture the `Close` error (writeback failures surface there); read-only closes discard it explicitly. |
| slog | Structured key-value attrs, `*Context` variants so handlers see trace ids, `slog.With` for repeated attrs, `LogAttrs` on hot paths. |
| Package layout | Name packages for what they provide, read at the call site. No `util`/`common`/`helpers`. `internal/` for non-public code. No stutter (`store.Client`, not `store.StoreClient`). |
| Table-driven tests | Slice of named cases + `t.Run` subtests. `t.Helper()` in assertion helpers, `t.Cleanup` (not `defer`) in setup helpers. |
| Narrow suppressions | For a genuine false positive, use `//nolint:<linter>` with a one-line justification. |

Examples: [references/patterns.md](${CLAUDE_SKILL_DIR}/references/patterns.md).
