---
name: verify-before-done
description: Evidence before the claim — never say it passed, worked, is done or fixed without having run the command that proves it, read the output and pasted an excerpt of it. Use BEFORE any claim of success or completion, before a commit, push, PR, marking a task done, moving on to the next task and accepting a subagent's report.
---

# Verify before done

**Principle:** evidence before the claim, always.

```
NO CLAIM OF COMPLETION WITHOUT FRESH EVIDENCE
```

If you didn't run the verification command in this message, you can't say it passes.

## The gate

Before claiming any state or showing satisfaction:

1. **Which command proves this?** Identify it.
2. **Run** the whole command, now.
3. **Read** the whole output, the exit code, how many failures.
4. **Does the output confirm it?** No → say the real state, with the evidence. Yes → claim it, with the evidence.
5. **Paste** the excerpt that proves it: the last lines and the result (`14 passed`, `exit 0`, `Found 0 errors`). Your summary of the output doesn't count as output.

Skipped a step, didn't verify — made it up.

## What each claim requires

| Claim | Requires | Not enough |
|---|---|---|
| Tests pass | command output with 0 failures | a previous run, "should pass" |
| Typecheck clean | typecheck output with 0 errors | the linter passed |
| Build works | build with exit 0 | linter, "the logs look ok" |
| Bug fixed | the original symptom tested, now passes | the code changed |
| Regression test works | red-green seen: remove the fix, fails; restore it, passes | passed once |
| Subagent finished | `git log`/`git diff` show the change, and you ran the tests | the report says "success" |
| Requirements met | line-by-line list against the plan | the tests pass |
| Screen works | the screen live, the gesture made, the result seen | the component test passed |

## State the exact size of what was verified

During the work you run **affected tests + typecheck**, not the full gate. So the sentence is "the affected tests passed (23/23) and the typecheck is clean", never "the suite passed". The full gate belongs to the release; don't imply you ran what you didn't. What wasn't verified is written in the report as not verified.

A failure you saw go by on screen that isn't yours goes into the report by name. Leaving out a red you saw is falsifying the report.

## Warning signs — stop

- "should", "probably", "looks like"
- Satisfaction before verifying ("Done!", "Perfect!", "It worked!")
- A commit, push or PR without verification
- Trusting a subagent's report
- Partial verification treated as complete
- "Just this once", fatigue, wanting to be done
- Any sentence that implies success without the command having run

| Excuse | Reality |
|---|---|
| "It should work now" | Run it. |
| "I'm confident" | Confidence isn't evidence. |
| "The linter passed" | A linter isn't a compiler. |
| "The agent said it worked" | Check it yourself. |
| "The partial check is enough" | Partial proves nothing beyond itself — and if it's partial, say so. |

## When

Before every claim of success, completion or fix, in any wording or synonym; before a commit, PR, marking a task done, moving on to the next task or handing the work to another agent. It also applies to what you report to the operator in a question: the "concrete case" is what you measured, not what you assume.
