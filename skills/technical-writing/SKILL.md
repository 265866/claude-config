---
name: technical-writing
description: "Layered technical-writing standard: Diátaxis structure, Google developer style sentences, STE instruction rules, and clear syntax. Use for /technical-writing or when writing or reviewing docs, RFCs, readmes, PR descriptions, or commit messages."
---

# Technical writing

Write so a tired engineer understands on the first read. Apply the **edit-prose** skill to every doc this skill touches. It owns the word-level catalog: filler, plain words, invented jargon, active voice, dashes, and formatting tells.

- When a rule makes a sentence worse, fix the sentence another way or leave it alone. A sentence that follows every rule and sounds unnatural has failed.
- The codebase is the word list. Write the real symbol, file, flag, or command name, not a synonym or a description of it.
- A named pattern is fine when the doc says what it means the first time.
- When you meet invented jargon that edit-prose does not list, propose the term and its replacement as an addition to edit-prose's abstract-metaphor rule in your reply, with the diff. Don't edit that skill.

## Vary the rhythm

A doc can obey every rule and still read mechanically.

- Mix sentence lengths. Short sentences land a point. Longer ones carry a fact with its condition or consequence. Split a sentence that carries two thoughts, and keep a long one that carries one.
- Have a view where the mode allows it. Explanation weighs trade-offs, so say what you make of them instead of listing pros and cons. Reference stays dry.
- Be specific. Not "schema changes can cause issues" but "a column rename fails the build".

## Pick the mode first (Diátaxis)

One document, one mode. Ask whether the content informs action or understanding, and whether it serves learning or work.

- Action + learning: **tutorial**.
- Action + work: **how-to**.
- Understanding + work: **reference**.
- Understanding + learning: **explanation**.

Use the compass on a whole document or on one sentence.

**Tutorial: learning by doing.** The learner's success is your job. Open with what the learner will build, not what they will "learn". Every step produces a visible result, and you tell them what they should see: the expected output, the prompt change, the log line. Cut explanation to one clause and a link. Write as "we", in commands: "First, do x. Now, do y."

**How-to: steps to a goal.** Solve a problem a person has, not an operation the machine can perform. Assume competence. Give actions only, and link background instead of including it. Allow forks: "If you want x, do y." Name the guide by the task: "How to calibrate the radar array", not "Radar array calibration".

**Reference: facts for lookup.** Describe only. No instruction, persuasion, opinion, or hedging. State facts, options, limits, and errors. Mirror the structure of the thing described, and generate from code where possible so it stays true.

**Explanation: understanding and why.** One bounded topic, readable away from the product. Each title should tolerate an implicit "About..." in front. Anchor on a real why question and give context: design decisions, history, constraints, alternatives. Opinion is allowed here and nowhere else.

Don't mix modes. Split and link instead.

## Write sentences to the reader (Google developer style)

- Talk to the reader as "you" (a tutorial uses "we"), in the present tense. Use "will" only for things that happen later.
- Write instructions and procedures as direct commands: "Click Submit.", "Install the component", never "the component must be installed" or "should be done".
- Put the condition or warning before the instruction it guards: "To delete the document, click Delete."
- Put the common case first and exceptions after.
- No buzzwords, no "please" in instructions, and never "simply", "easy", or "quickly" in a procedure.
- Don't pre-announce ("we will soon support...") and don't start consecutive sentences with the same phrase.
- Link text names where the link goes: the page title or a short description. Never "click here". Prefer a sentence of context on the page over a link off it.
- Headings carry the point, not just the topic ("Pick the mode first", not "Modes"). A task heading is a bare verb phrase ("Create an instance"). A concept heading is a noun phrase. One h1 per page, no skipped levels.
- Use numbered lists for sequences and bullets for everything else. Introduce a list with a complete sentence and keep items parallel.
- Code goes in code font. UI elements go in bold. Use serial commas. Drop "etc." and say up front that a list is partial.

## Make statements load one at a time (STE rules)

- One instruction per sentence. One thought per sentence everywhere else.
- Split instructions longer than about 20 words and other sentences longer than about 25.
- Give each word one meaning, and call each action and each thing by one name everywhere. A doc that says "the gate", "the ratchet", and "the budget check" for one thing teaches three things. Don't reword a sentence that didn't change.
- Avoid "-ing" words where you can. They take too many grammatical jobs.

## Leave no sentence open to two readings

- Keep words like "only" and "not" next to the word they change: "only fails on growth" and "fails only on growth" say different things.
- Break up long noun strings: "the proto import budget check script" becomes "the script that checks the proto-import budget".
- Make every "it", "they", and "this" point at one obvious thing. Repeat the noun when in doubt. Never use "this" or "which" to point at a whole clause.
- Don't drop verbs: "Phase 1 moves the converters and Phase 2 the runtime" leaves Phase 2 without one.
- Keep the small words that show structure. Keep "the" and "a" ("Remove backup file" reads two ways), "that" in "Ensure that the switch is off", and the repeated article in "the client and the host" when they are two things.
- Say which parts "and" or "or" joins when a sentence can group two ways. "Both...and", "either...or", and "if...then" disambiguate.
- Use periods, not semicolons.
- Make text in parentheses a full grammatical unit or its own sentence. Never form plurals with "(s)".
- No slashes: write "a, b, or both" instead of "a/b" or "and/or".
- Skip idioms, colloquialisms, and Latin abbreviations.

## PR descriptions and commit messages

Every layer except Diátaxis applies to them, with these exceptions:

- A commit subject follows the commit-agent's subject format, where articles are optional. A squash-merge subject takes the PR title.
- A PR title and body take their structure from the [Opening a PR](${CLAUDE_SKILL_DIR}/../../playbooks/opening-a-pr.md) playbook. The body may use first person and past tense for what happened and what you checked. A title may drop articles, despite the article rule above and edit-prose rule 33.
- A squash-merge body taken from GitHub's default text keeps that text, apart from the closing-keyword edits in Shipping step 6.
- Link worker logs, SHA lists, and metric tables instead of pasting them.

## Repo specifics

- Product UI strings are not documentation. Use the product's copy guidelines for those.
- Indent code snippets the way the language and repository require (YAML, for example, forbids tabs). Write real paths and real symbols.
- Make every count or tree claim true at the commit that lands it, and include the command that regenerates it.

## Worked example

Before:

> Configuration of the proto import ratchet budget script parameters is performed via budget.json. Note that it's important to remember that running with --write, which updates the committed budget to reflect the current count, should only be done when lowering it. If exceeded, CI fails.

After:

> `budget.mjs` reads the committed budget from `budget.json` and counts the files that import protos. If the count exceeds the budget, CI fails. Run `budget.mjs --write` only to lower the budget.
