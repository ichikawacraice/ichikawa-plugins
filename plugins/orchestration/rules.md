# Kit rules (orchestration)

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

**Flow.** The orchestrator receives the request, opens one **owner** session per item and talks to it. The owner plans, executes (through `orchestration:executor` when there are more than a few edits), checks and opens the PR. Nobody waits in a queue: each owner merges its own PR when that PR's CI passes.

**Branches.** `develop` is the working trunk: a branch starts from `origin/develop`, its PR goes back to `develop`, squashed. `main` is production and only receives a release (a fast-forward of `develop`, skill `toolkit:delivery-flow`); the push to `main` triggers the deploy. A project without `develop`: the trunk is `main`.

**Quality without a bottleneck.**
- **A skill is called, not remembered.** A step that cites a skill (`superpowers:<skill>`, `mattpocock-skills:<skill>`, `toolkit:<skill>`, `orchestration:<skill>`) starts by calling it with the Skill tool; the summary here doesn't replace its playbook. New or vague request → `superpowers:brainstorming`; bug → `superpowers:systematic-debugging` before touching anything; plan → `superpowers:writing-plans`; executor → `superpowers:subagent-driven-development`; new behavior → `superpowers:test-driven-development`; "done" → `superpowers:verification-before-completion`. Hooks refuse a new plan without `superpowers:writing-plans`, the executor without `superpowers:subagent-driven-development` and a `fix` commit without `superpowers:systematic-debugging`.
- Plan before touching anything (`superpowers:writing-plans`); test before the code when behavior changes (`superpowers:test-driven-development`).
- Run **only the affected tests** and the typecheck; the whole suite belongs to the release gate (CI or local, depending on the project). The commands are in the project's `CLAUDE.md`; without them, or with a slow or flaky test, `toolkit:lean-tests`.
- A test is a cost: one per visible behavior, nothing the typecheck already catches, wait on an event and never on the clock, subprocesses with a `timeout`.
- No "done" without the command's real output (`superpowers:verification-before-completion`).
- Agent review (`orchestration:reviewer`) only on risky items: authentication, permission or secret; money; a migration or data that does not come back; a diff above ~400 lines. On the others, a self-review (`superpowers:requesting-code-review`).
- Bug: cause measured before the fix (`superpowers:systematic-debugging`).
- A session without an item creates the item (`questions item new`) and declares its area (`questions item area`) before editing code: the board at the start shows what runs in parallel.
- `Read` of a large file with `offset`/`limit` (the hook refuses above 60,000 bytes without them); a generic subagent only with `model`.

**Code.** Early return instead of nesting; a named constant instead of a magic number; validate external input at the edge (schema) and never trust an API response. Secrets only in environment variables, never in code or in a versioned file; SQL always parameterized. No `console.log` in what goes into the PR. Commits as `type: description` (feat, fix, refactor, docs, test, chore, perf, ci).

**Models.** Whoever decides (plan, architecture, risk review) is Opus. Whoever carries out a closed plan is `orchestration:executor` (Sonnet). Whoever only reads is `orchestration:explorer` (Haiku). The owner is born with the item's `model` and `effort`, chosen by the orchestrator (table in the `orchestrator` skill; the `owner-model` hook refuses a `start_session` without both).

**Questions to the operator.** Every question comes whole: the concrete case in plain words for an outsider, what happens if they don't decide, and your recommendation with the reason. A question waiting on them goes to Inari **in the same turn it shows up in the chat or in the app's next-step box**: `questions new --title … --case … --if-undecided … --recommendation … --item IZA-F7`, and the id it prints (`IZA-Q12`) is the question's number in the chat, instead of `D1`, `D2`. A question only in the chat doesn't reach Inari; the end-of-turn hook flags a `**D…` or `**IZA-Q…` block without a record. A low-risk decision, or one with a strong recommendation: assume it, mark it *assumed, to confirm* and move on. Only the irreversible, the destructive, production, spending and whatever publishes outside wait for the operator. Another session's "ok" is not the operator's ok.

**Delivery.** The owner, when it finishes (done or not), records the delivery and archives itself (in away mode, it stays free for the orchestrator): `questions item deliver IZA-F7 --outcome delivered|partial|stopped --result … --measured … --not-measured … --next …`.

**Records.** An architecture decision becomes an ADR in `docs/adr/YYYY-MM-DD-slug.md` (`mattpocock-skills:domain-modeling`); a plan goes in `docs/plans/YYYY-MM-DD-slug.md` (`superpowers:writing-plans` defaults to `docs/superpowers/plans/`: hand it this path). No diary, no reserved number, no hand-written index. No version bump in a commit.

**Communication.** Times in the operator's time zone. Messages between sessions in up to 150 words; the detail goes in a file and the message carries the path. Never send a secret to another session: send the variable's name.
