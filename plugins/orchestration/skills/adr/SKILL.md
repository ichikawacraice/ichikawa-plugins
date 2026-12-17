---
name: adr
description: Records an architecture decision in docs/adr/YYYY-MM-DD-slug.md — title, Date, Status, Context, Decision, Alternatives considered, Consequences — with no number and no hand-written index; and answers "why did we do it this way?" by reading the existing ADRs. Use when the operator says "record this decision", "this deserves an ADR", "ADR for this", when choosing between frameworks, databases, core libraries or patterns with a trade-off, when deciding something that constrains future choices, or when someone asks why the code has a given shape.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# ADR

A decision that lives only in the conversation, in a PR comment or in someone's memory gets lost. The ADR keeps **the why** and **what was discarded** next to the code — exactly what someone will propose again six months from now.

## Does it deserve an ADR?

**Yes:** a decision that constrains future choices or that a reasonable person would question later — technology (framework, database, cloud), architecture pattern, API design and contract between systems, data modeling, infrastructure and deploy, auth and secrets strategy, test strategy, process (branches, release).

**No:** a variable name, formatting, a library picked for convenience that can be swapped in an afternoon.

**Signals:** "let's go with X", "X is better than Y", "the trade-off is worth it because…", comparing two options and reaching a conclusion, the Approaches section of a design (`orchestration:brainstorming`) that chose something structural.

## Where and how

- File: `docs/adr/YYYY-MM-DD-slug.md` — the date of the day of the decision, in the operator's time zone; a short kebab-case slug that states the decision (`2026-11-13-postgres-instead-of-mongo.md`).
- **No number, no reservation, no hand-written index.** The date orders them; `ls docs/adr` is the index. Two decisions on the same day are told apart by the slug.
- The folder doesn't exist? Create it when writing the first ADR (the ADR itself is the request; no README or separate template needed).
- A project that already has its own ADR convention (numbering, generated index, another template) — in the `CLAUDE.md` or in a `docs/adr/README.md` — follows its own.

## The template

```markdown
# <Decision, in one sentence>

**Date:** YYYY-MM-DD
**Status:** proposed | accepted | deprecated | superseded by [<title>](YYYY-MM-DD-slug.md)

## Context
<2–5 sentences: the problem, the constraints and the forces at play. Verifiable facts — commit,
file, measurement, real error. "It seemed cleaner" is not context. More than 10 lines, you cut too little.>

## Decision
<1–3 sentences, in the present tense: "We use X for Y.">

## Alternatives considered
### <Alternative 1>
- **Pros:** …
- **Cons:** …
- **Why not:** <the specific reason for the rejection>
### <Alternative 2>
…

## Consequences
- **Better:** …
- **Worse:** …
- **Risks:** <the risk and how it's mitigated>
```

"Alternatives considered" is mandatory: an ADR that only states the choice helps no one. "We chose it, period" is not a reason.

## Status

`proposed` → `accepted` → `deprecated` or `superseded`.

- **proposed:** under discussion, not in force yet. It's the status of an ADR you write on your own initiative, on a decision that belongs to the operator.
- **accepted:** in force and followed. Use it when the operator decided, or when the decision was already in the design they approved.
- **deprecated:** no longer matters (the feature is gone).
- **superseded:** another ADR replaced it — always with the link to the new one.

**Once merged, the decision isn't rewritten.** Changed your mind? A new ADR that says which one it replaces, and in the old one only the Status line changes to `superseded by [...]`. Before the merge, the ADR is still a draft and can be edited freely.

## Flow

1. Find the central decision and the problem that motivated it.
2. Gather the real alternatives (the ones that were considered, not invented to fill the section) and the reason for each rejection.
3. Write the consequences honestly: every decision has a cost.
4. Save the file in the PR of the change it explains — ADR and code go in together. A decision recorded after the fact carries the original date and the note `Recorded on YYYY-MM-DD.` under the Status.
5. Cite the ADR in the plan or spec that uses it, and the ADR cites it back.

An operator decision not yet taken (you only propose): the ADR goes in as `proposed`, and the question to them comes whole — the case in an outsider's words, what happens if undecided, the recommendation with the reason.

## "Why did we choose X?"

1. `ls docs/adr` and `grep -ril "<term>" docs/adr`.
2. Found it: read it and answer with the Context and the Decision, citing the file. If it's `superseded`, follow the link to the one in force.
3. Didn't find it: say there's no ADR about it and offer to record one, if the decision is the kind that deserves it.

## A good ADR

Specific ("we use Prisma", not "we use an ORM"); the why above the what; short (reads in 2 minutes); in the present tense; honest about the consequences; never cites an ADR in interface text (a label, an error message) — traceability lives in the code, the commit and the docs.
