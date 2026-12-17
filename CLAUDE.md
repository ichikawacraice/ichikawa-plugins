# ichikawa-plugins

The plugin kit (orchestration, toolkit, skill-packs, prompt-bar, design-wicomm, security). `develop` is the trunk; `main` is what machines install.

## Release after every PR

In this repository the release goes out **right after each PR merged into `develop`** (the operator's request on 13/11/2026: a fix can't sit on `develop` while sessions run the old version). That request is the operator's standing ok for the push to `main` here; in other projects, the release still asks for the ok every time.

Follow the `toolkit:delivery-flow` skill. The full gate (there is no CI in this repository), with the output shown:

```bash
node --test plugins/orchestration/tests/*.test.mjs
node --test plugins/toolkit/tests/*.test.mjs
node --test plugins/design-wicomm/hooks/tests/*.test.mjs plugins/design-wicomm/scripts/tests/*.test.mjs
node --test plugins/security/scripts/tests/*.test.mjs
claude plugin test plugins/prompt-bar
```

Green: `git push origin <develop sha>:refs/heads/main`, then `claude plugin marketplace update ichikawa-plugins` and `claude plugin update <plugin>@ichikawa-plugins` for each plugin that changed. A session opened before the release only picks up the new version when restarted.

A change under `plugins/toolkit/` also bumps `version` (patch) in `plugins/toolkit/.codex-plugin/plugin.json`, otherwise Codex keeps the old copy.

The release that renames plugins (orquestracao→orchestration, barra→prompt-bar, seguranca→security, stack removed) is not covered by `claude plugin update`: uninstall the old ones and install the new ones (see the README migration section).

## Tests (step 0 of `toolkit:lean-tests`)

The whole gate takes ~6 s (measured on 05/12/2026, one run, the commands in sequence, after `contas` left). Below ~1 min a selector isn't worth it: **affected tests = the whole gate**. Move up to step 1 (selection per plugin) when it goes past ~2 min.

- One file: `node --test <file>`; prompt-bar only runs whole: `claude plugin test plugins/prompt-bar`.
- Affected tests: the gate commands above.
- Typecheck: none; prompt-bar is TS and `claude plugin test` doesn't check types.
- Release gate: the same commands, before the push to `main`.
- Blind spot: none while "affected" is the whole gate. Tests read docs and skills by path (`readFileSync`), so whoever builds step 1 treats a change in `docs/` and `skills/` as affecting the owning plugin.
- A test server asks for port 0 and reads the one the system gave; drawing a port collides between sessions and lands on 5060, which `fetch` refuses (the guard is in `plugins/orchestration/tests/test-guards.test.mjs`).
- Language: every skill, agent and command that produces files carries the Language rule, and `PT-BR` appears only where it names the product locale (the guard is in `plugins/orchestration/tests/language-rule.test.mjs`).

## Docs ship with the code

A change the operator sees (button, screen, route, state file, command, color with meaning) updates the docs **in the same PR**, not later (the operator's request on 15/11/2026: the README fell two PRs behind the Panel):

- The root `README.md`: each plugin's section and the image captions.
- `plugins/<plugin>/README.md` of the plugin that changed.
- `docs/contracts.md` when a file in `~/.claude/ichikawa`, a command, the `bar.json` contract or the question and prefix format changes.
- `docs/images/` goes stale with the screen: if the change is visible in them, say in the PR that the images are stale.

Before committing, `grep` the READMEs and `docs/contracts.md` for the name of what changed (button label, route, class) and fix what was left behind. The PR body lists the docs touched, or says "docs: nothing to change" with the reason.
