---
name: debug
description: Systematic debugging — find the root cause before proposing any fix, in four phases (investigate, compare with what works, one tested hypothesis at a time, fix with a test that reproduces it). Use for ANY bug, failing test, broken build, unexpected behavior, slowness or integration error, BEFORE touching the code — especially in a hurry, when "the fix is obvious", or when a fix has already failed.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Debug

A symptom fix is a failure. Finding the root cause is faster than trial and error, including on a "simple" bug and including in a hurry.

```
NO FIX WITHOUT INVESTIGATING THE ROOT CAUSE FIRST
```

Without Phase 1 complete, you don't propose a fix.

## Phase 1 — Investigate the cause

1. **Read the whole error.** Full stack trace, line, file, error code. Warnings too. The error often already gives the answer.
2. **Reproduce.** Can you trigger it every time? What are the exact steps? Doesn't reproduce → gather more data, don't guess.
3. **What changed?** `git log`, `git diff origin/develop...HEAD`, a new dependency, config, environment.
4. **A multi-layer system** (CI → build → signing; API → service → database): before proposing a fix, instrument each boundary — what goes in, what comes out, whether the config/variable arrived — and run it once to see **where** it breaks. Only then investigate that layer.
5. **Trace backwards.** The error shows up deep in the stack? Ask: who called this with that value? And who called that? Go up until you find where the bad value comes from and fix it **there**, not where it blew up. With no way to walk up the stack by reading, put a log with `new Error().stack` right before the failing operation.

## Phase 2 — Compare with what works

- Find similar code in the same project that works.
- Following a pattern or a reference? Read the reference **entirely**, not skimming.
- List every difference between what works and what breaks, however small. Don't assume "that can't matter".
- What dependencies, configs and assumptions does the code have?

## Phase 3 — Hypothesis and test

1. **One hypothesis, written down:** "I think X is the cause because Y". Specific.
2. **Test it with the smallest possible change,** one variable at a time.
3. Worked → Phase 4. Didn't work → a **new** hypothesis, without stacking another fix on top.
4. **Don't know?** Say "I don't understand X". Don't pretend. Research more or ask.

## Phase 4 — Fix

1. **A test that reproduces it, before the fix:** the smallest possible case, automated if you can (`orchestration:tdd`). Watch it fail for the defect's reason.
2. **One fix, at the cause.** No "while I'm here", no refactor alongside.
3. **Check:** the test passes, the affected tests and the typecheck stay green, the original symptom is gone (`orchestration:verify-before-done`).
4. **After the cause, defense in depth** when the bad value crosses layers: validating at the entry, in the business rule and in the environment guard makes the bug structurally impossible, not just fixed.

### Three fixes failed? Stop.

Count the attempts. Fewer than three: go back to Phase 1 with what you learned. **Three or more:** the problem is architectural, not a hypothesis. Signs: each fix reveals shared state or coupling somewhere else; the fix calls for a big refactor; each fix creates a new symptom. Stop and take it to the operator, whole: what was tried, what each attempt revealed, what happens if you keep patching, and your recommendation (keep the pattern and its cost, or redo the part and its size).

## Wait on a condition, not on the clock

A flaky test with a guessed `sleep`/`setTimeout` is the classic cause. Wait for the condition you actually want (`waitFor(() => event arrived)`, `findBy…`, polling with a deadline and a clear message on timeout). A fixed time only when what's being tested is time (debounce, interval), and then document why.

## A test that pollutes state

A file or folder shows up and you don't know which test creates it: run the tests one by one and check for the artifact after each (bisection), instead of reading them all.

## Signs you're getting it wrong — back to Phase 1

- "Quick fix now, investigate later"
- "I'll change X and see if it works"
- "I'll change several things and run the tests"
- "I'll skip the test, check by hand"
- "It must be X, I'll fix it"
- "I didn't quite get it, but this might work"
- A list of fixes without investigation
- "One more attempt" after two
- The operator asks "isn't this happening?", "will it show…?", "stop guessing", "are we stuck?" — you assumed without verifying

## When there's no root cause

If the investigation shows it really is environmental, timing or external: document what you investigated, handle it properly (retry with a limit, a deadline, a clear error message) and add logging for next time. But 95% of "there's no cause" are incomplete investigations.
