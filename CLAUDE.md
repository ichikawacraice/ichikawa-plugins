# ichikawa-plugins

The plugin kit (toolkit, skill-packs, security, design-wicomm). `develop` is the trunk; `main` is what machines install.

## What the kit is and isn't

Helper skills that work the same on the machine and in a claude.ai thread (the operator's request on 27/12/2026):

- **Don't recreate** orchestration, a question queue, away mode or an Inari integration: claude.ai projects do that.
- **No Claude Code hooks.** What is essential lives in a skill or in `CLAUDE.md`.
- **No skill is mandatory** for a commit or a PR.
- **No top-level `bin/`** in a plugin: claude.ai refuses it (`claude plugin validate plugins/<plugin>` warns).
- **Everything runs on Linux.** What only serves the Mac says so.
- **A new pack** in `skill-packs` comes in with its benefit stated in the PR.
- **Every PR says what changes for Izanagi, DrWise and Squadmind,** the projects that can't break.

## Release after every PR

In this repository the release goes out **right after each PR merged into `develop`** (the operator's request on 13/11/2026: a fix can't sit on `develop` while sessions run the old version). That request is the operator's standing ok for the push to `main` here; in other projects, the release still asks for the ok every time.

Follow the `toolkit:delivery-flow` skill. The full gate (there is no CI in this repository), with the output shown:

```bash
node --test plugins/toolkit/tests/*.test.mjs
node --test plugins/design-wicomm/scripts/tests/*.test.mjs
node --test plugins/security/scripts/tests/*.test.mjs
```

Green: `git push origin <develop sha>:refs/heads/main`, then `claude plugin marketplace update ichikawa-plugins` and `claude plugin update <plugin>@ichikawa-plugins` for each plugin that changed. A session opened before the release only picks up the new version when restarted.

A change under `plugins/toolkit/` also bumps `version` (patch) in `plugins/toolkit/.codex-plugin/plugin.json`, otherwise Codex keeps the old copy.

## Tests (step 0 of `toolkit:lean-tests`)

The whole gate takes a few seconds. Below ~1 min a selector isn't worth it: **affected tests = the whole gate**. Move up to step 1 (selection per plugin) when it goes past ~2 min.

- One file: `node --test <file>`.
- Affected tests: the gate commands above.
- Typecheck: none, there is no TypeScript.
- Release gate: the same commands, before the push to `main`.
- Blind spot: none while "affected" is the whole gate. Tests read docs and skills by path (`readFileSync`), so whoever builds step 1 treats a change in `docs/` and `skills/` as affecting the owning plugin.
- In a cloud container, 8 tests of `atelier-copy.test.mjs` fail for lack of a `wicomm-atelie` checkout (`WICOMM_ATELIE`) and 3 of security are skipped without gitleaks and semgrep: environment, not code. Run them on a machine that has both when the change touches `base/`, `theme/`, `scripts/lib/`, `scripts/data/` or the scanners.
- A test server asks for port 0 and reads the one the system gave; drawing a port collides between sessions and lands on 5060, which `fetch` refuses (the guard is in `plugins/toolkit/tests/test-guards.test.mjs`).
- Language: every skill, agent and command that produces files carries the Language rule, and `PT-BR` appears only where it names the product locale (the guard is in `plugins/toolkit/tests/language-rule.test.mjs`).

## Docs ship with the code

A change the operator sees (skill, agent, command, install step) updates the docs **in the same PR**, not later (the operator's request on 15/11/2026: the README fell two PRs behind the Panel):

- The root `README.md`: each plugin's section.
- `plugins/<plugin>/README.md` of the plugin that changed.
- `docs/third-party.md` when an adapted text or a dependency comes in or leaves.

Before committing, `grep` the READMEs and `docs/` for the name of what changed and fix what was left behind. The PR body lists the docs touched, or says "docs: nothing to change" with the reason.
