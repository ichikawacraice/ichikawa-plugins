---
name: tdd
description: Test-driven development — write the test, watch it fail for the right reason, write the minimum to pass, refactor on green. Use when implementing any feature, bug fix, refactor or behavior change, BEFORE writing the production code. Also when reviewing whether a test actually proves something.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# TDD

Write the test first. Watch it fail. Write the minimum to pass.

**Principle:** if you didn't see the test fail, you don't know whether it tests the right thing.

```
NO PRODUCTION CODE WITHOUT A TEST THAT FAILED FIRST
```

Wrote the code before the test? Delete it and start over from the test. Don't keep it "as a reference", don't "adapt" it while writing the test: you will adapt it, and that's testing after.

**Applies to:** a new feature, a bug fix, a refactor, a behavior change.
**Exceptions:** a throwaway prototype, generated code, a configuration file. Outside these, the exception is a risk decision — proceed without TDD only by marking it *assumed, to confirm* and the reason.

## Red → green → refactor

### Red: the failing test

One minimal test, one behavior, a name that states the behavior, real code (mocks only when unavoidable).

```typescript
test('retries three times before giving up', async () => {
  let attempts = 0;
  const operation = async () => {
    attempts++;
    if (attempts < 3) throw new Error('failed');
    return 'ok';
  };
  expect(await withRetry(operation)).toBe('ok');
  expect(attempts).toBe(3);
});
```

Bad: `test('retry works')` with a chained `jest.fn()` that asserts how many times the mock was called — it tests the mock, not the code.

### Watch it fail — mandatory

Run only the test (the project's affected-tests command, with the file). Check:
- it **fails**, not an import or syntax error;
- the message is the expected one;
- it fails because the feature is missing, not because of a typo.

**Passed right away?** You're testing what already exists. Fix the test. **Errored?** Fix the error and run it until it fails the right way.

### Green: the minimum

The simplest code that passes. No options, parameters or "while I'm here" the test doesn't ask for (YAGNI).

### Watch it pass — mandatory

Run it again. Check: the test passes; the **affected tests** for the change and the project's **typecheck** (the commands in the `CLAUDE.md`) stay green; the output is clean, no error or warning. The test fails → fix the code, not the test. Another test broke → fix it now; a failure you didn't cause goes into the report by name.

The full gate doesn't run on every cycle: it belongs to the release. During the work, affected tests + typecheck. How many tests to write, how to keep a test from being slow or flaky and how the project picks the affected ones: `orchestration:lean-tests`.

### Refactor — only on green

Remove duplication, improve names, extract functions. Stay green. Don't add behavior.

Next behavior, next failing test.

## A good test

- **Minimal:** one thing. "and" in the name? Split it.
- **Clear:** the name describes the behavior (`'rejects an empty email'`, not `'test1'`).
- **States the intent:** shows the API you wanted to have.
- **Before writing it, name the production change that would make it fail.** If none would, the test proves nothing.
- **Assert real behavior**, never the mock's behavior.
- **Test-only code lives in the test utilities**, not in a production class.
- **Understand a dependency's side effects before faking it.**
- **Input before the assertion:** the list the test walks has an item; `toHaveLength(0)` on a list that never loaded passes without measuring anything.

## Bug: test first

Found a bug? Write the test that reproduces it, watch it fail, fix it, watch it pass. The test proves the fix and stops it from coming back. Never fix a bug without a test. Investigating the cause is `orchestration:debug`.

## Rationalizations that change behavior

| Excuse | Reality |
|---|---|
| "Too simple to test" | Simple code breaks. The test takes 30 seconds. |
| "I'll test later" | A test written later passes on the first try — and that proves nothing. You check the cases you remembered, not the ones you'd discover. |
| "I already tested it by hand" | A manual test isn't recorded, isn't repeated when the code changes. |
| "Deleting hours of work is waste" | The time is already gone. The choice is rewriting with confidence or keeping code you don't trust. |
| "I need to explore first" | Explore. Then throw it away and start with the test. |
| "Hard to test" | Hard to test = hard to use. Simplify the interface; too much coupling calls for dependency injection. |
| "The existing code has no tests" | You're touching it. Add a test for what you touch. |

**Signs to stop and start over:** code before the test; a test that passed right away; you can't explain why it failed; "just this once"; "the spirit, not the ritual".

## Before saying you're done

- [ ] Every new function has a test
- [ ] You saw each test fail, for the expected reason
- [ ] You wrote the minimum to pass
- [ ] Affected tests and typecheck green, clean output — with the output pasted (`orchestration:verify-before-done`)
- [ ] Edge cases and errors covered
