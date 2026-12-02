# Rationale template

The prose that accompanies the type sketch. One page. Sentence-case headings, no boilerplate. Replace the italic notes with actual content.

## Problem

*One paragraph. What we're trying to do, and what about the existing system or constraints makes the shape non-obvious. If [Phase A](../SKILL.md#phase-a-ground-the-problem) surfaced constraints the design must honor (existing types to interop with, callers we can't break, invariants that crossed our boundary), name them here so the reader sees the same constraints you saw.*

## Usage (caller's view)

*Write this first. Show the README or quickstart the consumer reads, plus two or three realistic call sites in their own code: what they import, what they call, and what comes back. Derive the type sketch in [Shape](#shape) from this. When the two diverge, change the sketch, not the usage.*

## Shape

*The recommended architecture. Data structures first. Then how data flows through the signatures. Name the load-bearing decisions. State which invariants are encoded in types, where validation lives, and what the system deliberately does not do. State what complexity the public surface hides, what stays exposed to callers, and why the interface is no larger than needed. Cite the principle behind each decision (for example, `per boundary-discipline`) without restating it.*

## Synthesis decision

*Filled in by the coordinator. After a Phase B comparison, record the base and why, what was taken from each other candidate, and what was rejected and why. When the comparison ran only at the user's request, also record the request and why it looked unnecessary. For a settled design, name the constraint or existing decision that made comparison unnecessary.*

## Tradeoffs accepted

*One bullet per tradeoff the chosen shape makes. Form: "we accept X in exchange for Y." Name anything a future reader might mistake for an oversight, including things that look like premature optimization or premature simplification.*

## Alternatives considered

*Name the alternatives actually considered within this design, with a line on why each lost, judged on the complexity they expose or hide. When an approved design or established pattern settles the shape, record that constraint instead of inventing a rival. Don't list the other runners' candidates here.*

## Open questions and risks

*Things you noticed during the sketch that the human needs to weigh in on, and risks worth flagging before implementation starts. Phrase as questions, not assertions, so the human's answer is the resolution rather than a comment.*

## Next implementation step

*The first thing to build against the sketch. One sentence. What you'd start writing immediately after synthesis (or after Phase C sign-off, if a checkpoint was opted into).*
