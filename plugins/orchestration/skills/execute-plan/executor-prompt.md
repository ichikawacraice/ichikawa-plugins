# Template for the request to the executor

Use it when launching `orchestration:executor` for a plan task. Replace what's between `<>`. Don't pass `model`: the agent already runs on Sonnet; change it only when relaunching a task that got blocked for lack of reasoning.

```
Agent(subagent_type: "orchestration:executor", description: "Task N: <name>")

You implement Task N of the plan `<docs/plans/YYYY-MM-DD-slug.md>`.

## The task
Read ONLY the "### Task N" section of the plan, plus "Global constraints" and
"Assumed decisions". It is your requirement; the exact values are there.
Don't read the other tasks.

## Where it fits
<one line: what comes before, what depends on this>

## From what came before
<interfaces and decisions from earlier tasks that the task's text doesn't know;
"nothing" if none>

## Resolved ambiguity
<your decision on any ambiguous point you noticed; "none" if none>

## Folder and branch
Work in `<absolute path>`, branch `<branch>`. Don't switch branches,
don't push, don't rebase.

## In a wave (only when the task goes out together with others)
Other executors are working RIGHT NOW in this same folder, on other files.
- Touch only: <exact list of the task's Files:>. Need another file:
  stop and report NEEDS_CONTEXT.
- Run only your tests: `<task tests>`. Don't run the whole project's typecheck,
  lint or formatter, nor install a dependency: they see the others' half-done
  work. An error in a file that isn't yours: ignore it and mention it in the report.

## How to work
1. Follow the steps in order, with TDD: write the test, run it and SEE IT FAIL for
   the right reason, implement the minimum, run it and see it pass.
2. Verification: `<affected tests>` and `<typecheck>` (in a wave, only your tests).
   During the work run only the test for what's changing; the whole commands
   once at the end. Don't run the full gate.
3. Don't commit: whoever launched you checks and commits.
4. Reread your diff before reporting: did you do everything the task asks? Only what
   it asks (YAGNI)? Did you follow the house pattern? Do the tests assert behavior,
   not the mock? Clean output, no warnings? Found something, fix it before reporting.

## Don't
- Don't launch subagents — neither a helper nor a reviewer. The review, when there is one,
  comes from the session that called you.
- Don't restructure outside the task. A file growing beyond what the plan expects:
  stop and report DONE_WITH_CONCERNS.
- Don't guess. An architecture decision with more than one valid path, code
  you can't understand by reading, or uncertainty about the approach: stop
  and report BLOCKED or NEEDS_CONTEXT. Bad work is worse than none.

## Report (up to 15 lines, in the user's language)
- **Status:** DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT
- Red: the command and the failing line before the implementation, and why it was the expected failure
- Green: the command and the summary (e.g. "14/14 passing, typecheck 0 errors")
- Files changed
- Concerns, if any
If BLOCKED or NEEDS_CONTEXT: what blocks, what you tried, what you need.
```
