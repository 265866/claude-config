# Python patterns

Code examples for the rules in `SKILL.md` that benefit from one. See [Type System Discipline](../../../references/principles/type-system-discipline.md) and [Boundary Discipline](../../../references/principles/boundary-discipline.md) for the principles. Everything targets Python 3.12+.

## Modern annotations

```python
# Don't
from typing import List, Optional, TypeVar, Generic

T = TypeVar("T")

def first(items: List[T]) -> Optional[T]: ...

class Stack(Generic[T]): ...

# Do
def first[T](items: list[T]) -> T | None: ...

class Stack[T]: ...

type Pair[T] = tuple[T, T]
```

Bounds and constraints go inline: `def largest[T: (int, float)](xs: list[T]) -> T`, `class Repo[M: Model]`. Use `TypeVar` only when a library still requires it.

## Tagged unions

Each state carries exactly the fields that exist in that state.

```python
@dataclass(frozen=True, slots=True)
class Loading: ...

@dataclass(frozen=True, slots=True)
class Ready:
    diff: Diff

@dataclass(frozen=True, slots=True)
class Failed:
    error: str

type DiffState = Loading | Ready | Failed

match state:
    case Loading():
        render_spinner()
    case Ready(diff=diff):
        render(diff)
    case Failed(error=error):
        render_error(error)
    case _:
        assert_never(state)  # type error when a variant is added, runtime error if one slips through
```

A `type` alias is a `TypeAliasType`, not a class, so `isinstance(x, DiffState)` raises `TypeError`. Match on the variant classes.

## Domain primitives

```python
AccountId = NewType("AccountId", str)
Cents = NewType("Cents", int)

def parse_account_id(raw: str) -> AccountId:
    if not ACCOUNT_RE.fullmatch(raw):
        raise ValueError(f"invalid account id: {raw!r}")
    return AccountId(raw)

def transfer(source: AccountId, dest: AccountId, amount: Cents) -> None: ...
```

NewType over numbers degrades under arithmetic: `Cents + Cents` is plain `int`. When units must survive math, wrap them in a dataclass instead. A small closed set that doesn't warrant an `Enum` can be a `Literal["asc", "desc"]`.

## Dataclasses over dicts

Defaults: `frozen=True` unless mutation is the point, `slots=True` for memory and typo-proofing, `kw_only=True` when there are several same-typed fields. Drop `slots=True` where it bites. It breaks zero-arg `super()` on Python versions before 3.13.14 and `@cached_property` on every version, and a slotted dataclass inheriting a non-slotted base still gets a `__dict__`, so it buys nothing. attrs adds what stdlib dataclasses lack: validators, converters, and `__init__` hooks.

## Boundary validation

External means HTTP bodies, `json.loads`, subprocess output, files, environment, and database rows.

```python
class Payment(BaseModel):
    id: PaymentId
    amount_cents: int
    currency: Currency

def settle(payment: Payment) -> None: ...  # trusts the type

settle(Payment.model_validate_json(body))  # edge
```

`model_validate_json` parses raw JSON bytes; `model_validate` takes an already-decoded object, such as a database row. `TypeAdapter` validates non-model shapes: `TypeAdapter(list[Payment]).validate_json(body)`.

## `Any` and `cast` discipline

`Any` disables checking for everything it touches and spreads through inference. External data enters as parsed types (see Boundary validation), never `Any`. Prefer restructuring so `cast()` isn't needed.

```python
# Don't. cast asserts and checks nothing; a wrong shape crashes far from here.
user = cast(User, json.loads(body))

# Do
user = User.model_validate_json(body)
```

`# type: ignore` always carries an error code and a reason: `# type: ignore[union-attr]  # stub bug in libfoo 2.3`. A `TypeGuard` helper must actually verify the claim, because a lying guard hides the bug behind a name that says it's safe.

## Parameter variance

`list` and `dict` are invariant, so a `list[AdminUser]` argument is rejected where `list[User]` is declared. `Iterable` when you only loop once, `Sequence` when you need `len` or indexing, `Mapping` for read-only dict access, all from `collections.abc`. Take a mutable type only when the function mutates it.

## Narrow exceptions

```python
# Don't. Catches typos (NameError, AttributeError) and real bugs alike, then hides them.
try:
    config = load_config(path)
except Exception:
    logger.error("config failed")
    config = {}

# Do. A missing file has a defined meaning here; malformed input becomes a chained domain error.
try:
    raw = tomllib.loads(path.read_text(encoding="utf-8"))
except FileNotFoundError:
    raw = {}
except tomllib.TOMLDecodeError as e:
    raise ConfigError(f"invalid config at {path}") from e
```

`from None` deliberately hides an implementation detail. Bare `except:` also traps `KeyboardInterrupt` and `SystemExit`.

## Context managers

Own resources get `@contextmanager` with the release in a `finally`.

## Structured concurrency

The event loop holds only weak references to tasks, so a bare `create_task` result can be garbage collected mid-flight and its exception vanishes. A genuinely long-lived background task gets a strong reference and a done-callback.

```python
async with asyncio.TaskGroup() as tg:
    tasks = [tg.create_task(fetch(url)) for url in urls]
results = [t.result() for t in tasks]
```

Failures arrive as an `ExceptionGroup`. Sub-exceptions can themselves be groups when TaskGroups nest, so a flat loop over `eg.exceptions` handles only one level:

```python
try:
    async with asyncio.TaskGroup() as tg:
        tg.create_task(fetch(a))
        tg.create_task(fetch(b))
except* httpx.HTTPError as eg:
    for e in eg.exceptions:
        logger.error("fetch failed", exc_info=e)
```

`asyncio.wait_for` is fine for a single awaitable. The `TimeoutError` from `asyncio.timeout` is catchable only outside the `async with` block.

## Generators

Generator expressions feed reducers without an intermediate list: `sum(r.amount for r in records)`.

## pathlib

The platform default text encoding is not UTF-8 everywhere, so pass `encoding=`.

## `match` for structure

```python
match cmd:
    case Move(x=x, y=y):
        go(x, y)
    case Say(text=""):  # the empty case is a pattern, not a guard
        pass
    case Say(text=text):
        speak(text)
    case _:
        assert_never(cmd)
```

Two caveats. A bare name in a `case` binds, it does not compare, so match against `Color.RED`, not a local `RED`. A guard (`case Say(text=t) if t:`) doesn't narrow the negative branch, so it breaks `assert_never` exhaustiveness. Prefer patterns when you want the checker's proof.

## Comprehension restraint

Side effects never go in a comprehension. A list built only to be discarded is a loop.

## Protocols

```python
class MessageSink(Protocol):
    def post_message(self, text: str) -> None: ...

def notify(sink: MessageSink, text: str) -> None:  # no import of the slack module
    sink.post_message(text)
```

No ABC registration, inheritance, or adapter classes. Add `@runtime_checkable` only if something genuinely needs `isinstance` against it; the type checker doesn't.

## No mutable defaults

A mutable default is evaluated once and shared across every call.

## No util dumps

A helper used by one module lives in that module. Split a module when it serves two distinct concerns, not when it hits a line count.

## Logging with context

```python
logger = logging.getLogger(__name__)  # module level

logger.info("payment settled", extra={"payment_id": payment.id, "amount_cents": payment.amount_cents})

try:
    settle(payment)
except SettlementError:
    logger.exception("settlement failed", extra={"payment_id": payment.id})
    raise
```

Pass lazy args, not f-strings: `logger.debug("retrying %s", url)` skips formatting when the level is off. Two `extra` caveats. The stdlib default formatter never renders `extra` keys, so the payoff needs a structured formatter (`python-json-logger`, or structlog's stdlib integration, where you bind context with `log.bind(payment_id=...)` instead). A key that collides with a reserved `LogRecord` attribute (`message`, `asctime`, `module`, ...) raises `KeyError` at the call site.
