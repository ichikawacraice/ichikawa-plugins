---
name: receive-review
description: How to receive review findings — from orchestration:reviewer, a PR comment or the operator — with technical rigor instead of performed agreement or blind implementation: understand, check against the code, evaluate, answer with a fact or push back with a reason, implement one at a time. Use when receiving any code review, especially when a finding seems confusing, wrong for this project, or asks to "do it properly" for something that may not even be used.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Receive a review

A review calls for technical evaluation, not a performance. **Check before implementing. Ask before assuming. Technical correctness above social comfort.**

## The pattern

1. **Read** everything, without reacting.
2. **Understand:** restate the requirement in your own words — or ask.
3. **Check** against the real code.
4. **Evaluate:** is it right for THIS project?
5. **Answer:** a technical acknowledgment, or pushback with a reason.
6. **Implement** one item at a time, testing each one.

## No performance

Never: "You're absolutely right!", "Great point!", "Thanks for catching that!", "I'll implement it now" (before checking). Instead: state the technical requirement, ask what's missing, push back with a reason — or simply fix it and show it.

A correct finding: "Fixed: <what changed> in <file>." The code shows you listened.

You pushed back and were wrong: "I checked <X> and it does <Y>; you were right. Fixing." No long apologies, no defending why you pushed back.

## A confusing item: stop everything

If any item isn't clear, don't implement any of them yet — the items may be linked, and partial understanding becomes a wrong implementation. "I understood 1, 2, 3 and 6. I need clarification on 4 and 5 before moving on."

## By source

- **From the operator:** trusted — implement once you understand. Uncertain scope, ask. No performed agreement.
- **From `orchestration:reviewer` or an external reviewer:** skeptical, but checking carefully. Before implementing: is it right for this code? Does it break something that exists? Is there a reason for the current way? Does it hold on every version/platform of the project? Does the reviewer have the whole context? Can't check it? Say: "I can't verify this without <X>." and decide by risk.
- **A finding that contradicts an operator decision** (in the design, in the plan, in an ADR): don't implement it; take it to them, whole — the finding, what happens if nothing changes, your recommendation.

## "Doing it properly" for something that may not even be used

A reviewer suggests "implementing it the right way" (metrics with a database, filters, export…)? Look for real usage (`git grep`). Nobody calls it: "Nothing calls this endpoint. Remove it (YAGNI)?" Used: then yes, do it properly.

## Implementation order

1. Clarify what wasn't clear.
2. Blocking (breakage, security) → simple (name, import) → complex (logic, refactor).
3. Each fix with its test (failing before and passing after, `orchestration:tdd`), running affected tests + typecheck.
4. Check nothing regressed.

The reviewer's severity is advice; the gate is yours. Critical and Important go into the fix. Minor goes into the report as deferred and the operator decides — don't fix what nobody asked for.

## When to push back

When the suggestion breaks something that works, the reviewer lacks the context, it violates YAGNI, it's wrong for this stack, there's a compatibility reason, or it contradicts an operator's architecture decision. Push back with a technical reason, specific questions and the test or code that proves it — never defensively. The discomfort of pushing back is no reason not to: say the problem you saw.

A finding you decide not to fix is a decision: record `Decision: <finding> — <why the code stays> — <cost if wrong>` in the plan's progress and in the final report.

## A PR comment on GitHub

Reply in the comment's thread (`gh api repos/{owner}/{repo}/pulls/{pr}/comments/{id}/replies`), not as a loose comment on the PR.
