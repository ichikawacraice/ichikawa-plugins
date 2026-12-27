---
name: click-audit
description: Audits a screen's gestures by following each click to its final state — what the handler writes, what the route writes, who moves the visible effect, how the screen rereads — to find the button that "does nothing" ("o botão não faz nada"), the optimistic effect that jumps back and the state the database doesn't have. Use when someone says a button doesn't work and the code looks right, after touching a gesture or route that writes, or before the PR of a screen with an action that writes. Not for an isolated API bug or visuals.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Click audit

The usual read checks that the handler exists, doesn't break and has the right type. It doesn't check whether the **final state** is what the button's label promises. Typical case: a *New email* button called `openEditor()` and then `clearSelection()`, and the second one reset the first as a side effect. Both worked; the button did nothing.

A gesture's state lives in four places, and the defect is almost always in the seam between them:

| Where | What it is |
|---|---|
| **Local state** | the component's state |
| **Bet (optimistic effect)** | the effect that goes in on the gesture, before the server's response |
| **Server decision** | whether the gesture is allowed, what it writes and **who moves** the visible effect (the route itself or a background process) |
| **Observation** | how the screen learns the outcome: response, reread, polling, event |

**The declared map first:** if the `AGENTS.md`/`CLAUDE.md` or a doc it cites already says where the bet, the gesture's decision and the observation live, start from it. **Without a map**, find them in the code (the bet hook, the route that decides, the polling) and propose recording what you found as the project's map. Two conventions are the criterion: **an async action has a visible state** and **the effect goes in immediately, and a refusal undoes it**.

Reproducing requires the dependencies installed; in a new worktree, install them first. Without that the audit only gets to "read in the code".

## Step 1 — the map of what each gesture writes

```
GESTURE: <label> in <Component:line>
  handler writes (local):  <setX, bet(...), ...>
  route called:            <POST /api/...>  → open the ROUTE and list what IT writes
  who moves the visible:   route | background process | other
  what it writes LATER:    <what the other process writes later> — and WHO TELLS the screen
  how the screen rereads:  response brings the state | reread | polling of <what> — and when it STARTS
  where the effect shows:  <this component | another on the same page>
  what the label promises: <what the person expects to see afterwards>
```

Read the actual route: the screen can only anticipate what **the same request** writes. A route that only enqueues a command doesn't write the effect — whoever processes the queue writes it, later.

## Step 2 — follow each click, in order

For each gesture: each call in the handler, in order — what it reads, what it writes, what it resets in other fields, what it fires asynchronously. Then check the patterns.

**The six classics:**

1. **One call undoes the previous one** — a setter with a side effect resets what the previous one set.
2. **A race between async calls** — the final state depends on who arrives last.
3. **A stale closure** — `setX(x + 1)` with a captured `x`; a dependency missing from `useCallback`.
4. **A missing transition** — it says *Save* and only validates; it says *Delete* and only sets a flag.
5. **A dead branch** — the condition guarding the action is always false there.
6. **An effect that undoes the gesture** — a `useEffect` watches the field the click changed and puts it back.

**The ones for gestures that write and observe:**

7. **A bet inside the server state.** Written into the list that came from the server, the first reread — of any item — erases it, and the item jumps back. The bet lives outside, next to the base.
8. **Anticipating what another process writes.** It paints a state the database doesn't have, and nothing undoes it — the route's `ok` isn't a refusal.
9. **A half-anticipated fact.** The request writes four fields and the screen anticipates one: the rest of the screen contradicts what was just done. All or nothing.
10. **The `finally` that releases the bet before the reread.** It shows the OLD value during the reread. The bet dies at the server's first fresh news, not at the response.
11. **A refusal that doesn't undo — or undoes wrongly.** Without state, it goes back to what it was; with the real state, that beats the starting one. And the reason shows up where the gesture was.
12. **Fired and forgot.** A spinner only for the milliseconds of enqueueing; "nothing changed" without a message; a failure without the real reason.
13. **Polls the side effect, not the action.** A counter that "should reach zero" instead of the round's state: a partial batch freezes the screen. The round has its own id and state.
14. **Doesn't survive.** State in a module variable (gone on recompile) or only in memory (gone on F5); polling that doesn't revalidate when coming back to the tab; a dead process becomes an eternal spinner.
15. **Double click.** The button doesn't switch to "running" and fires twice.
16. **About what.** A spinner at the top and nothing marked in the list.
17. **The gap until the process picks it up.** The route answers 202 with `pending`; the polling only starts when the server says "running". Nobody rereads in between. The observation starts on the GESTURE, on the command.
18. **Local state seeded from the prop.** `useState(row.text)` with `key={row.id}`: the reread brings the new one and the component doesn't remount. The `key` changes along (`${id}:${updatedAt}`), or the state resyncs.
19. **The effect shows up in ANOTHER component** that doesn't reread — each one says something different.
20. **A `fetch` that throws is a refusal too.** Without `try/catch`, the bet stays up and "busy" freezes the screen. A `401/403` with an error body isn't "no round" — check `r.ok` before reading the body.

## Step 3 — the report

One block per defect, with its **provenance**:

```
CLICK-NN [CRITICAL|HIGH|MEDIUM|LOW] · <pattern N>
  Gesture:     <label> in <file:line>
  Trail:       1. <call> → writes {…}
               2. <call> → RESETS {…}   ← conflict
  Expected:    <what the label promises>
  Actual:      <what happens>
  Provenance:  read in the code | reproduced in a DOM test | reproduced in the LOCAL browser
  Fix:         <specific>
```

"Read in the code" is a hypothesis until reproduced. Each confirmed defect gets a DOM test that reproduces it, seen red before the fix (`mattpocock-skills:tdd`; for where the test lives, `ui-tests`). A cause that doesn't show up in the reading: `mattpocock-skills:diagnosing-bugs`.

## Scope

- **One screen:** after a new screen, or when someone says a button doesn't work.
- **One primitive** (bet helper, gesture decision, polling, a route that writes): audit ALL consumers (`git grep -l <symbol>`).
- **The whole app:** first build Step 1 for every route that writes — it's the input for the rest —, then one audit per screen (in parallel, if there's a way).

## Traps

- **Reproducing by clicking triggers real work.** A gesture can enqueue a job that costs money. Reproduce in a DOM test or in the LOCAL environment with demo data — and check the URL before clicking: it may be production, logged in.
- **The label is the specification.** The expected comes from what the button SAYS, not from what the code seems to want.
- **A green sweep isn't a correct screen.** Checking that the command is observed doesn't prove the screen shows the outcome.
