---
name: parallel-agents
description: Launches several subagents at once when there are two or more independent problems — failures in different subsystems, broad reads in separate areas, plan tasks on disjoint files — with a focused, self-contained request for each, and then integrates and checks. Use for several unrelated failures, for research that covers several parts of the code, or when the operator says "do it in parallel", "send some agents". Don't use it when the problems are linked or compete for the same files.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Parallel agents

A subagent works with isolated context. You assemble exactly what it needs, it doesn't inherit your conversation, and your context stays free to coordinate. Independent problems investigated one after the other waste time: **one agent per independent domain, all launched at once.**

## When

1. Are there several problems? No → one agent (or you).
2. Are they independent — understanding one doesn't require the other, fixing one doesn't fix the other? No → one agent investigates them all together.
3. Can they run without competing for state — files, local database, port, server? No → in sequence.
4. Yes to all three → parallel.

**Don't use it** when the failures are linked (fix one, the others go away), when you need to see the whole system, in exploratory debugging (you don't know yet what broke), or when the agents would edit the same files.

## Which agent

| Work | Agent | Why |
|---|---|---|
| Read a lot and return the conclusion (where X is, how Y works, who uses Z) | `orchestration:explorer` (Haiku) | Only reads; cheap |
| Code for a task from a closed plan | `orchestration:executor` (Sonnet) | Carries out what was already decided |
| Review of a risky item | `orchestration:reviewer` | See `orchestration:review` |
| Decide, design, judge | you, on Opus | Whoever decides doesn't delegate the decision |

Agents that write in parallel share the **same folder** when each one's files are disjoint and declared, none commits and none runs the whole project's typecheck, lint or formatter (that's how `orchestration:execute-plan` runs its waves). If they share a file, a dependency, a lockfile or a generated file, they go in sequence or each in its **own tree** (`isolation: "worktree"`). Afterwards, the worktrees' branches are merged into yours, one at a time, checking each one.

## How

1. **Group by domain:** what's broken in each area (e.g. tool abort · batch completion · concurrent approval).
2. **One request per agent,** with:
   - **scope:** one test file, one subsystem, one question;
   - **goal:** "make these tests pass", "say where and how X is decided";
   - **pasted context:** the error messages, the test names, the paths — it knows nothing beyond that;
   - **constraints:** "don't touch production code", "read only", "don't raise the timeout";
   - **output:** what to return and in how many lines (e.g. "root cause and what changed, up to 15 lines").
3. **Launch them all in the same message.** Several calls in one response = parallel; one per response = sequence.
4. **While they run,** carry on with what doesn't depend on them. Don't keep polling.

```
Fix the 3 failing tests in src/agents/abort-tool.test.ts:
1. "aborts with partial capture" — expects 'interrupted at' in the message
2. "mixes completed and aborted" — the fast tool gets aborted instead of completed
3. "counts pending" — expects 3 results, gets 0
They look like timing problems. Find the cause: timing or a real defect?
Replace fixed waits with waiting on the event; don't just raise the timeout.
Return: the cause and what changed, up to 15 lines.
```

## Common mistakes

- **Too broad** ("fix all the tests") → the agent gets lost. One file, one subsystem.
- **No context** ("fix the race") → it doesn't know where. Paste the error and the names.
- **No constraint** → it refactors everything. Say what not to touch.
- **Vague output** ("fix it") → you don't know what changed. Ask for the summary.
- **Implicit model** → the agents above already have a model; a generic agent without `model` inherits the session's, the most expensive.

## When they come back

1. Read each summary.
2. Did any touch the same code as another? A conflict gets resolved before moving on.
3. Run **yourself** the affected tests and the typecheck of the whole (`orchestration:verify-before-done`) — an agent's report is a claim.
4. Spot-check: agents make systematic mistakes.
