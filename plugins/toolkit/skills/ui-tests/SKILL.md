---
name: ui-tests
description: What to test on a React screen and where each test lives — component (Testing Library on JSDOM) or end to end (Playwright) —, how to query, fake the network, wait without the clock, handle a flaky test and which commands to run. Use when writing or fixing a component, hook, page or flow test ("teste de tela"), when deciding between component and end-to-end, or when a screen test fails sometimes ("teste instável"). Not for API or pure function tests.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# UI tests

A screen test checks what the person **sees and does**, not how the component organizes itself inside. It mounts the component with the same providers as production, acts through accessible roles and labels and asserts what shows on screen or the effect observable from outside (the call that went out, the callback that fired). Internal state, the child's props, how many times it rendered and the DOM's shape stay out.

**The browser is always Playwright's Chromium,** in tests, captures and throwaway scripts alike, never the installed Google Chrome (it belongs to the user), and whatever opened it closes it by PID, on error too.

For the cycle of one test, use `mattpocock-skills:tdd`. For the project's test strategy (what runs on the PR, time, selection), `lean-tests`.

## Where each test lives

JSDOM has no layout or CSS engine. The boundary comes from that:

| The case | Where |
|---|---|
| Hook, presentational component, form with a rule | **Component** |
| An async action's states (loading, done, failed) and the refusal that undoes | **Component**, with the network faked |
| Layout that matters, scrolling, drag and drop, paste, animation | **End to end** |
| iframe, new window, download, cross-origin flow | **End to end** |
| The multi-page flow that can't break (sign in, find, save, see it saved) | **End to end**, few and chosen |
| Color contrast | **End to end** or the project's accessibility tool (axe on JSDOM turns that rule off) |

One component runner per project (vitest or jest, whichever already exists).

## Component test

**Queries, in this order:** role and accessible name (`getByRole('button', { name: /save/i })`), label (`getByLabelText('Email')`), text; then `alt` and `title`; `getByTestId` only as an emergency exit. A role query that fails is usually an accessibility defect, not the test's.

**Variants:** `getBy*` fails if it doesn't find; `queryBy*` returns `null` (to assert absence); `findBy*` waits for what comes after async work.

**Gestures with `userEvent`,** not `fireEvent`: one `userEvent.setup()` per test and every gesture with `await`.

**Wait without the clock:** `await screen.findByText(...)`, `await waitFor(() => expect(...))`, `waitForElementToBeRemoved(...)`. A fixed wait passes on an idle machine and fails on a loaded one.

**The network faked at the network layer** (MSW or whatever the project uses), not `fetch` swapped by hand. A request no handler serves **fails the test** (in MSW, `onUnhandledRequest: 'error'`). Each test swaps the response it needs (500, delay, refusal) and the handler goes back to the default afterwards.

**Providers in one place:** a `renderWithProviders` in the test utility, with the data client created **once per test** and without automatic retry.

**Hook:** `renderHook` with the providers' `wrapper`, only through the public API; whatever changes state inside `act`. An `act()` warning in the console is a real defect.

**Accessibility:** axe in the test of every interactive component (missing label, invalid ARIA, image without `alt`, heading order).

**No DOM snapshots:** they break on every tweak and get approved without reading. Snapshots only for a pure function's output.

## What every screen that writes requires

One test per gesture that writes:
- **An async action has a visible state:** each outcome triggered by the faked response, asserted **where the person acted** — loading (with the response held), done, failed.
- **The effect goes in immediately and a refusal undoes it:** with the response held, the screen already shows the result; with the server's refusal, it goes back to what it was and says why.

The code looks right and the gesture "does nothing"? `click-audit` follows the click to the saved state; the defect it finds becomes a test here.

And always:
- **Input before the assertion:** the list has an item, the element read exists.
- **Absence with proof of presence:** before `expect(queryByText('Error')).toBeNull()`, show that the text appears when it should.
- **Red for the right reason:** the test fails because of the defect, not a broken import or a wrong query.

## End to end (Playwright)

- **Locator by role:** `page.getByRole('button', { name: 'Save' })`, `page.getByLabel('Email')`.
- **Wait for what matters:** locators and `expect(...).toBeVisible()` already wait; for the network, `page.waitForResponse` with the gesture's route. No `waitForTimeout` nor `networkidle`.
- **One browser by default** (chromium); another only with a written reason.
- **The screen's server:** the config's `webServer` starts the dev server and reuses the one already running outside CI.
- **Trace only on failure:** `trace: 'retain-on-failure'`, screenshot and video likewise. The HTML report doesn't open on its own (`--reporter=list` in the session).
- **Its own test data:** the flow creates what it reads; it doesn't depend on the others' order nor on production data.
- **Installing the browser** (`npx playwright install`) downloads a large file: it's project setup, with the user's ok.

## Flaky test

Failing sometimes is a defect, not bad luck.
1. **Measure:** `npx playwright test --repeat-each=10 <file>` (or the component file run several times). One failure in ten is already flaky.
2. **Find the cause** (`systematic-debugging`), almost always: a fixed wait; a click before the element is ready or during an animation; state shared between tests; data another test deleted; the real clock on a loaded machine.
3. **Quarantine it while it isn't fixed:** mark the test, don't delete it. `test.fixme(true, 'flaky: <cause>; <who fixes it>; until <date>')` in Playwright; in the others, `it.skip` with the same comment. Run `--repeat-each=10` before taking it out of quarantine. A quarantine without an owner and a date is a deleted test.
4. **Fix the cause.** Automatic retry hides the defect; it's only acceptable in CI and doesn't count as a fix.

## The commands

**During the work, only what the change affects:** the affected-tests command and the typecheck the project's instructions (`CLAUDE.md` or `AGENTS.md`) declare, pointing at the file when you can:

```bash
npx vitest run src/components/Form.test.tsx
npx jest src/components/Form.test.tsx
npx playwright test --reporter=list e2e/save-order.spec.ts
```

The whole suite and every end-to-end test belong to the release gate, not to each round.

In the session, don't:
- **Watch mode** (`vitest` without `run`, `jest --watch`, `playwright test --ui`): it holds the session open.
- **Coverage on every round:** it costs double; run it when the question is coverage.
- **Many workers in end to end:** each worker takes a browser; `--workers=2` is usually enough on the local machine.

## What goes in the report

The command that ran and the real output (the last lines and the exit code), not your summary of it. A screen test that "passed" without the screen live (the server didn't start, the route gave 404) didn't pass: say what the test saw (`verification-before-completion`).
