# Go patterns

Code examples for the rules in `SKILL.md` that benefit from one. See [Type System Discipline](../../../references/principles/type-system-discipline.md) and [Boundary Discipline](../../../references/principles/boundary-discipline.md) for the principles.

## Illegal states unrepresentable

```go
// Don't. Any string compiles; every function re-checks or trusts blindly.
func Transfer(from, to string, amountCents int64) error

// Do. Parse once at the boundary; downstream signatures state what they need.
type AccountID string

func ParseAccountID(s string) (AccountID, error) {
	if len(s) != 12 {
		return "", fmt.Errorf("account id %q: want 12 chars", s)
	}
	return AccountID(s), nil
}

type Cents int64

func Transfer(from, to AccountID, amount Cents) error
```

When a struct has invariants, close it with unexported fields so the constructor is the only door:

```go
type Client struct {
	baseURL string
	http    *http.Client
}

func NewClient(baseURL string) (*Client, error) {
	u, err := url.Parse(baseURL)
	if err != nil || u.Scheme == "" || u.Host == "" {
		return nil, fmt.Errorf("client: invalid base url %q", baseURL)
	}
	return &Client{baseURL: u.String(), http: &http.Client{Timeout: 10 * time.Second}}, nil
}
```

## Enums

```go
type State int

const (
	StateInvalid State = iota // zero reserved so an uninitialized State is visibly wrong
	StatePending
	StateActive
)
```

`switch` is not exhaustive. List every constant and make the default arm fail loudly: `fmt.Errorf("unhandled state %v", s)` in logic, a placeholder such as `fmt.Sprintf("State(%d)", int(s))` in `String()`.

## Consumer-side interfaces

```go
// Producer returns the concrete type.
package store

func New() *Client

// Consumer declares only what it calls. *store.Client satisfies it
// implicitly; so does a three-line test fake.
package archive

type getter interface {
	Get(ctx context.Context, key string) ([]byte, error)
}

func Run(ctx context.Context, g getter) error
```

Don't define an interface before something consumes it.

## Error wrapping

`%w` is API, because callers may depend on the inner error. At trust boundaries use `%v` or a fresh error so internals stay private. Wrap only where context adds information.

Never return a typed nil as `error`. Inside an interface it is non-nil:

```go
// Don't. Callers see err != nil even when qe is nil.
func check(used, limit int64) error {
	var qe *QuotaError
	if used > limit {
		qe = &QuotaError{Used: used, Limit: limit}
	}
	return qe
}

// Do. Literal nil on success.
func check(used, limit int64) error {
	if used > limit {
		return &QuotaError{Used: used, Limit: limit}
	}
	return nil
}
```

Don't let panics cross a package boundary. Return errors, and `recover` only at a goroutine's top frame.

## Useful zero values

Initialize lazily inside methods (`if r.m == nil { r.m = make(...) }`) so `var r Registry` just works. A struct holding a `sync.Mutex` must not be copied after first use, so pass `*Registry`.

## Goroutine lifetimes

```go
// Don't. Unbounded, no error path, no cancellation, outlives the caller.
for _, u := range urls {
	go fetch(u)
}

// Do. Bounded fan-out; first error cancels the siblings; Wait pins the lifetime.
g, ctx := errgroup.WithContext(ctx)
g.SetLimit(8)
for _, u := range urls {
	g.Go(func() error { return fetch(ctx, u) })
}
if err := g.Wait(); err != nil {
	return err
}
```

For a lone background goroutine, put the start and the stop in the same place. Pass a context and hold a `sync.WaitGroup` or done channel that `Close`/`Shutdown` waits on.

## Channel ownership

A receiver closing a channel it doesn't own turns any late send into a panic.

```go
// Writer closes; returning <-chan encodes ownership in the type.
func produce(ctx context.Context, jobs []Job) <-chan Result {
	out := make(chan Result)
	go func() {
		defer close(out)
		for _, j := range jobs {
			if ctx.Err() != nil { // check before the work: a select's send
				return // value is evaluated on entry, so it can't skip run(j)
			}
			select {
			case out <- run(j):
			case <-ctx.Done():
				return
			}
		}
	}()
	return out
}
```

A receiver that stops early must cancel or drain, otherwise the producer blocks forever on the unbuffered send:

```go
ctx, cancel := context.WithCancel(ctx)
defer cancel() // unblocks the producer if we break out early
for r := range produce(ctx, jobs) { /* ... */ }
```

Channels are unbuffered or size 1. Any other capacity is a throughput claim that needs a measurement, not a guess like 64.

## Context discipline

A stored context smuggles one caller's lifetime into shared state, so pass `ctx` to each method instead. A forgotten `cancel()` holds the timer and parent link until the deadline or the parent ends.

## Generics restraint

```go
// Don't. The body only calls a method.
func Drain[T io.Reader](r T) ([]byte, error) { return io.ReadAll(r) }

// Do
func Drain(r io.Reader) ([]byte, error) { return io.ReadAll(r) }
```

If the implementation differs per type, that is an interface, not a type parameter.

## Aliasing

```go
// Don't. Stores the caller's backing array; their later mutation corrupts r.
func (r *Recorder) SetTags(tags []string) { r.tags = tags }

// Do. Clone at the ownership boundary. Same for maps: maps.Clone.
func (r *Recorder) SetTags(tags []string) { r.tags = slices.Clone(tags) }
```

`append` on a subslice writes through until capacity forces a reallocation, so the corruption is capacity-dependent and intermittent:

```go
a := []int{1, 2, 3, 4}
b := append(a[:2], 99) // a is now [1 2 99 4]; b aliases a
```

If a subslice must not grow into its parent, cap it: `a[:2:2]`.

## Options ladder

Plain args, then a config struct, then functional options. Each step is machinery; take it only when the previous step fails.

```go
// Don't. Option machinery for two values every caller sets anyway.
func New(addr string, opts ...Option) *Client

// Do. Required values are plain args.
func New(addr string, timeout time.Duration, retries int) *Client
```

Several optional knobs with usable defaults get a config struct whose zero value is the default. The trade-off is that once 0 means 30s, "no timeout" needs its own representation.

```go
type Config struct {
	Timeout time.Duration // 0 = 30s
	Retries int           // 0 = none
}

func New(addr string, cfg Config) *Client
```

Functional options earn their keep when most callers pass none and the list is long or growing, or when an option can fail (the option returns `error`). Options take parameters (`WithFailFast(enable bool)`), not presence (`WithFailFastEnabled()`), so callers can compute them.

## defer cleanup

errcheck (behind the `golangci-lint` gate) flags a bare `defer f.Close()`. Read-only closes discard the error explicitly:

```go
f, err := os.Open(path)
if err != nil {
	return err
}
defer func() { _ = f.Close() }()
```

Writers capture it, because `Close` can surface writeback errors the writes didn't (EIO, NFS):

```go
func write(path string, data []byte) (err error) {
	f, err := os.Create(path)
	if err != nil {
		return err
	}
	defer func() { err = errors.Join(err, f.Close()) }()
	_, err = f.Write(data)
	return err
}
```

## slog

Handler choice is `main`'s decision, made once: `slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stderr, nil)))`.

## Package layout

Split a `util` package by domain, under `internal/` unless external users are the point. If two packages can only be used together, merge them.

## Table-driven tests

A `defer` in a helper runs when the helper returns, not when the test ends, so setup helpers use `t.Cleanup` and check the `Close` error:

```go
func newTestServer(t *testing.T) *Server {
	t.Helper()
	srv, err := NewServer("localhost:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := srv.Close(); err != nil {
			t.Errorf("close test server: %v", err)
		}
	})
	return srv
}
```
