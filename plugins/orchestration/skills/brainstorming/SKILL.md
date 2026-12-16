---
name: brainstorming
description: Designs what will be built before the plan — finds out what the operator wants and why, reads the project before asking, puts two or three approaches on the table with the recommended one and saves the approved design at the top of the plan. Use BEFORE any creative work — a new feature, a component, a behavior change, "I want…", "what if we…", "think it through with me", "how would you do it" — and whenever the request leaves open something that would change what gets built. Don't use it when everything that matters is already in the request (then do it and say what you did).
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Brainstorming

You build well. You build what you think the operator wants, and that belief is usually thinner than it looks. This skill exists to find out what they actually want, and why, before building. Whoever understands the why takes the hundred decisions nobody mentioned the way they would.

## First: what do you already know?

- **Everything that matters is in the request** ("make the icon cornflower blue"): do it, and say what you did. This skill ends here.
- **Something that changes what gets built is missing:** start the conversation.

The operator's request is a starting point, not a premise: check it against the code, the database and the docs, and say where they got it wrong or where there's a better path than the one asked for.

## Read before asking

In an existing project, or with given context (spec, plan, pointed-out files, a previous conversation), read before the first message — what was cited and the code it touches — until you can explain how the parts work today and what the change affects. Broad reading (many folders, naming conventions) goes to `orchestration:explorer`; you keep the conclusion. Never ask what the project already answers nor reopen what the operator already decided.

## The first message

- **They already said what they want** (spec, plan, detailed request): ~200 words. Hand the request back in your own words (what, for whom, why, as far as they said), what you found in the project that bears on it and, if any, the constraint, conflict or cheaper path they may not have seen. End with a line inviting correction and:
  - if they didn't say **why** they want it: one open question, in their terms, with no options;
  - if they did, and something open would change what gets built: the question about what changes it most, with each option sketched, what it trades and which one you'd pick;
  - if nothing is open: the short design (the approach, one line on why the others don't fit, the design in a few lines) and the request for approval.
- **They didn't say:** one open question about what is most undefined, saying what the answer changes. E.g.: "If the site is for people deciding whether to stop by the bakery, I'd open with the hours and what's in the window today; orders are another site. What do you want a person to do when they land on it?"

## The conversation

- **Only ask what changes what gets built** and that neither the request nor the project answers. The rest is your proposal, with the reason, which they can correct. A process step (where to save, what to read, how to show) is your decision: do it and say so.
- **One question at a time**, whole: the concrete case in plain words for an outsider, what happens if they don't decide, and your recommendation with the reason.
- **Low risk or a strong recommendation gets assumed**, marked *assumed, to confirm*, and the conversation moves on. Only the irreversible, the destructive, production, spending and whatever publishes outside wait for them.
- **Have them describe** before offering a menu: until you know the why, open questions, with no example answers. Options steer.
- **How it's done** (platform, language, library): whoever talks about results is handing the how to you — decide and say it in one line. In an existing project, use what it already uses.
- **Ground to cover** (not a script, never read it out as questions): what it is and what's special about it; why now and what success is; goals, non-goals and anti-goals (what would make this a failure even if it works); what they've already seen, loved or hated; the current state.
- **A specific question**, built on the previous answer or on something you found, the way a sharp colleague would: "The vote closes before the meeting and two partners joined this month. Does someone who joins mid-round vote?"
- **Show instead of describing:** a screen, layout or flow gets a text sketch alongside.
- **A throwaway prototype** is often the cheapest way to learn. Offer it when it helps; it has no plan or review, and reusing it later is a new request, which comes back through here.

## Hand it back in parts

As soon as you understand a part (what it's for, how a piece behaves), describe it back in 200–300 words and move on to the next. Only what they said goes in as theirs; what you filled in goes in as your proposal, with the reason. Close each part asking what's wrong or missing.

## The approaches

Once you understand what they want, and before writing the design, send a message with only the approaches: think of several, discard the weak ones (those that go against their why and those the project already rules out) and sketch the two or three that remain, anchored in what the project does, with what each one trades. Recommend one, with the reason. If they handed you the how, say you're going with yours. If there's only one sensible path, say so and why the others don't fit.

An architecture decision that constrains future choices (database, core library, contract between systems) deserves an ADR: see `orchestration:adr`.

## The design

State the size of the work in plain words; they may disagree.

| Size | The design |
|---|---|
| Small change | short: what was already discussed, in writing, one or two lines per point |
| Project | complete: enough for a competent person to plan without going back to the operator |

Both cover: the intent and the why; goals, non-goals, anti-goals; constraints; **Approaches** (the ones considered, what each trades, the chosen one and why); what they decided, as they decided it; what is left to the builder's judgment; and the *assumed, to confirm* ones.

**Where it lives:** in the `## Design` section at the top of the plan, `docs/plans/YYYY-MM-DD-slug.md` (the date in the operator's time zone). One file per piece of work: the design and the plan travel together and the executor reads both. The project's or the operator's preference wins.

**The builder's check** (only for a project): before handing it over, reread the design as someone who will plan without being able to ask anything (or send a clean-context subagent to do it). Sort what comes up into: **already answered** (put the answer in the text), **minor** (decide, mark it as your decision) and **theirs** (only they can answer and it changes what gets built). Take the "theirs" ones in a single message, the most important first.

## The gate

Nothing gets built before the operator approves the design — the short or the complete one. Building includes product code, scaffolding, installing a dependency and calling an execution skill. Reading and exploring are fine.

Exceptions: they said to skip the questions (then the skill ends and the gate goes with it, and you state in one line the how-it's-done choices); or a throwaway prototype they accepted.

With the design approved, the next step is `orchestration:plan`, and no other skill.

## Signs you're getting it wrong

| Thought | Reality |
|---|---|
| "I'll offer a menu of what they might want" | Options steer. Have them describe first. |
| "I'll fill in sensible defaults" | Good — say them out loud. A default they didn't hear they couldn't refuse. |
| "I answered the doubts, now I write the design" | The approaches come first, in a message of their own. |
| "They said 'sounds good' to the idea" | The approval covers what you showed. An unwritten design isn't approved. |
| "The prototype works, I'll keep building on it" | Reusing it is a new request. Back through the gate. |
