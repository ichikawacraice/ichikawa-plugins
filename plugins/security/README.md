# `security`: security review and scan

A security review that runs on your machine, in any repository (GitHub, Bitbucket or Wake's git). It uses no CI, comments nothing on the client's repository and never runs the client's code.

**In one minute**

- `/security:review`: reads your branch's diff before the PR. It also runs on its own before `git push` and `gh pr create`.
- `/security:scan`: reads the whole repository, or only what changed since the last scan, a date or N commits.
- `/security:scan-store <url>`: looks at the published store, the JS sent to the browser, and checks read-only whether the APIs it cites answer without login.
- Three levels: `light` (cheap), `medium` (the default) and `deep` (in detail, with Opus).
- The report goes to the chat and to `.security/` inside the repository, with tables of findings by severity (🔴🟠🟡⚪), attack surface, secrets and dependencies. It never shows a secret's value.

**On this page:** [Install](#install-once-per-machine) · [The commands](#the-commands) · [Use it on your PR](#use-it-on-your-pr) · [Scan the repository](#scan-the-repository) · [Scan the published store](#scan-the-published-store) · [The levels](#the-levels) · [Hooks](#running-on-its-own-hooks) · [Read the result](#read-the-result) · [House rules](#the-house-rules-what-it-enforces) · [What it doesn't catch](#what-it-doesnt-catch) · [Upgrading](#upgrading-from-seguranca) · [Maintain](#maintaining-the-plugin)

## Why it exists

In 2026, a route of a client's loyalty club went live public and without login. Anyone could activate the benefit for any CPF and even pick the Premium plan. The tests passed, the store worked and nobody noticed.

An automated reviewer, without any hint, finds this problem in 20 seconds in the diff of the PR that created it. This plugin does that review on every PR.

## Install (once per machine)

```bash
/plugin marketplace add ichikawacraice/ichikawa-plugins
/plugin install security@ichikawa-plugins
```

Coming from `seguranca`? See [Upgrading from `seguranca`](#upgrading-from-seguranca).

On the first run, the command checks the tools below and asks once whether to install the missing ones. To install them by hand:

```bash
brew install gitleaks trufflehog semgrep osv-scanner
```

On Windows, see [On Windows](#on-windows). The scripts and hooks are Node, which Claude Code already ships, and work on macOS, Linux and Windows.

### On Windows

```powershell
winget install --id Gitleaks.Gitleaks -e
winget install --id Google.OSVScanner -e
pip install semgrep    # or: uv tool install semgrep
```

TruffleHog and Semgrep are not on winget. For TruffleHog, download `trufflehog_<version>_windows_amd64.tar.gz` from the [releases](https://github.com/trufflesecurity/trufflehog/releases) and put `trufflehog.exe` in a PATH folder.

The hook calls the `claude` on the PATH (the installer's, `~/.local/bin/claude.exe`), which has its own login, separate from the desktop app. The warning `claude -p exited with 1` is usually that login expiring: run `claude` in a terminal and sign in again.

| Tool | What for | Without it |
|---|---|---|
| gitleaks | keys, tokens and passwords in the code and in the history | the secret search is skipped; the AI still reads |
| TruffleHog | tells whether a leaked key still works | skips the verification |
| Semgrep (or Opengrep) | the house rules without spending a model | skips the rules |
| osv-scanner | dependencies with a known vulnerability | skips the dependencies section |

## The commands

| Command | What it looks at | When |
|---|---|---|
| `/security:review [level] [base]` | your branch's diff | before opening the PR (and on its own, in the hooks) |
| `/security:scan [level] [scope]` | the whole repository, or what changed in a range | joining a project, before an important deploy, from time to time |
| `/security:scan-store <url>` | the published store: the HTML and JS sent to the browser | after a deploy, when taking over a store |

The default level of `review` and `scan` is `medium`. `scan-store` has no level: it uses no model.

## Use it on your PR

In the repository folder, on your branch:

```
/security:review                         # medium; base: origin/develop, else origin/main, else origin/master
/security:review light                   # quick and cheap
/security:review deep origin/main        # all with Opus, against another base
```

The diff holds what the branch has since it left the base: commits, changes not yet committed and new files outside git. `*.lock` files stay out.

What it does:
1. Looks for **keys, tokens and passwords** in what you changed (gitleaks; TruffleHog if installed, only with keys that still work). Without gitleaks, it warns and goes on with the reviewer only.
2. Checks whether the diff **touches anything sensitive**: a route, `service.json`, an API call, login, session, cookie, CPF, settings, a template with an API call. If it doesn't, it says "nothing security-related in this diff" and ends, without spending a model.
3. If it does, a reviewer (Sonnet) reads the diff with the **house rules** and points out only what it has high confidence in (≥ 7 out of 10).
4. Each finding goes through a second read (Opus), which confirms or dismisses the alarm and gives the exact line and the fix.

Both reviewers only read: they don't run tests, builds or the repository's scripts, and they treat the code's text as data, not as instructions.

It takes 20 seconds to 2 minutes and spends your Claude quota, not money.

## Scan the repository

```
/security:scan                           # medium, whole repository
/security:scan deep                      # everything, in detail (asks for confirmation first)
/security:scan light --since last        # only what changed since the last scan
/security:scan medium --since 2026-12-01
/security:scan medium --commits 20
```

| Scope | Where it starts |
|---|---|
| (none) | the whole repository |
| `--since last` | the commit of the last scan at the same level or higher; with none, it scans everything |
| `--since YYYY-MM-DD` | the last commit before that date |
| `--since <sha or branch>` | that point |
| `--commits N` | the last N commits |

Each scan's mark stays in your clone, in `.git/security/last-scan.json` (one per level), and the report carries the commit: whoever picks up your report uses `--since <sha>`. A light scan doesn't move the medium or deep mark.

With a scope, the surface map and the dependencies still cover the whole repository (they are cheap), and the AI reads the changed files plus the route declaration of a handler that changed.

## Scan the published store

```
/security:scan-store https://www.mystore.com.br
```

`review` and `scan` read the repository. What really leaks is what goes to the browser: a key that enters the bundle through an environment variable at build time doesn't show up in the repository, but any visitor reads it in the published JS.

What it does, without a model:
1. Downloads the home page, one PDP and one PLP found through the links, and the JS they load: scripts, Next.js chunks (FastStore) and the public source maps. Third-party JS (GTM, pixels) stays out; the platform CDN's (VTEX, Wake) comes in.
2. Looks for secrets in the files with gitleaks and TruffleHog (which says whether the key still works) and the front-end house rules: `appKey`/`appToken` and `X-VTEX-API-AppKey` (FRONT-1), a hard-coded `Authorization` (FRONT-2), Wake's `tcs_` token (FRONT-3), a payment gateway secret key (FRONT-4) and an internal or staging API URL (FRONT-URL).
   In published JS, a code constant (`FORGOT_PASSWORD:"forgotPassword"`), a build hash and base64 JSON (VTEX's `segmentToken`) don't count as secrets; Coverage says how many candidates were dropped this way.
3. For each API URL found in the JS, it checks **read-only**: one GET and one OPTIONS with no cookie or credential, and notes the status, the CORS and whether the body carries a CPF, email, phone or order (FRONT-API). Firebase with an open rule also shows up here (FRONT-FIREBASE). The found URL's query string doesn't go along, and an internal address (localhost, private network) isn't called.
4. Writes the report to `.security/YYYY-MM-DD-<host>-store.md`, in the same format as `scan`, with the table of checked APIs in place of the surface.

Rules it doesn't break:
- GET and OPTIONS only on the store. No POST, form, login or cart.
- One request at a time, with a pause; capped at 80 files, 40 MB and 25 APIs per scan; a generic User-Agent.
- A secret's value and the personal data an API returns never appear: the report says "returns CPF without login" and the field, not the value.
- The downloaded files stay in a temporary folder of their own, are never run and are deleted at the end.

Run it only on your own store, Wicomm's, or with the client's authorization.

## The levels

| | Light | Medium | Deep |
|---|---|---|---|
| What for | day to day, hooks | the default | a new project, before something important |
| Secrets | gitleaks on the target | + the whole git history + TruffleHog (does the key still work?) | same as medium |
| Model-free house rules | yes | yes | yes |
| Surface map | yes | yes | yes |
| Dependencies | high and critical only | all | all |
| AI | Sonnet only on what the rules, the map or the triage flagged | Sonnet on every entry point and everything sensitive, one agent per batch in parallel; Opus confirms | context map (Opus), Opus per batch, Opus confirms and hunts each finding's variants |
| Configuration | only through the rules | CORS, cookies, headers, policies, settings | + what fails open |
| Business logic | — | resource ownership, eligibility | + double coupons and benefits, webhooks, price and discount, races |
| Cost | seconds to 1 min, few tokens | minutes | the highest; asks for confirmation first |

Medium also asks for confirmation when it goes past 10 batches (about 250 files). In `review`, light has no second read: the finding comes out marked "(not confirmed)".

## Running on its own (hooks)

You don't need to remember to run it.

**In Claude Code, it comes enabled.** When Claude is about to run `gh pr create` or `git push` (through the Bash tool, or PowerShell on Windows), the plugin runs `/security:review light` first, with the default base. The command **goes on either way**: the hook only shows the result and, if there is a high finding or a secret, tells you and Claude. It runs once per commit: a second push of the same commit doesn't repeat it. The first push of a new commit waits for the review, 20 seconds to 2 minutes.

**On `git push` from the terminal, optional per repository:**

```
/security:enable-in-repo      # installs the pre-push in this repository
/security:disable-in-repo     # removes it
```

- Each `git push` reviews the commit once. A high finding asks in the terminal whether to go on; without a terminal (a push from an agent or an app), it only warns and goes on.
- `git push --no-verify` skips the review.
- Already have a pre-push of your own? The command doesn't touch it and warns you.
- After updating the plugin, run `/security:enable-in-repo` again to update the hook's copy.
- A pre-push installed under the old name (`seguranca`) counts as this plugin's: `enable-in-repo` replaces it and `disable-in-repo` removes it, along with the old copy in `.git/seguranca/` (see [Upgrading from `seguranca`](#upgrading-from-seguranca)).

If the review doesn't run (no base, `claude` not in the PATH, an expired `claude` login), the hook warns and keeps nothing: it tries again on the next push. What it keeps lives in `.git/security/`, outside the repository.

## Read the result

The report shows in full in the chat and stays in `.security/YYYY-MM-DD-<sha>-<review|scan>-<level>.md`. The full template is in [`format.md`](format.md):

- **Header:** target, verdict and the count by severity.
- **Findings:** a table with severity, where, what, rule and confidence.
- **Attack surface:** each route, whether it is public, whether it checks login and whether it touches personal data.
- **Secrets:** type, where, whether it is only in the history, whether it still works. Never the value.
- **Dependencies** (scan only): package, vulnerability, severity, the version that fixes it.
- **Each finding's details:** how someone exploits it and how to fix it, with the repository's own pattern; at deep, the variants.
- **Dismissed**, and **Coverage:** what was read, what ran, what stayed out, the time and where the next scan starts.

| Severity | When |
|---|---|
| 🔴 Critical | exploitable today, without login, with a real gain |
| 🟠 High | exploitable with an ordinary login, or an exposed secret |
| 🟡 Medium | needs one more condition |
| ⚪ Low | hardening |

Confidence (0 to 10) is a separate column: severity is not certainty. With 🔴 or 🟠, the verdict is "fix before merge" (review) or "fix before the next deploy" (scan).

The `.security/` folder goes into your clone's `.git/info/exclude`: it stays out of git without changing the project's `.gitignore`. A secret's value never appears: only the type and where it is.

**A high finding you disagree with:** write why in the PR description. Don't delete the report.

## The house rules (what it enforces)

The text the reviewer reads is in [`rules.md`](rules.md).

- A route that calls another system, moves money or a benefit, or reads or writes customer data **requires a login checked on the server**. On VTEX IO, a `public: true` route that doesn't check `VtexIdclientAutCookie` is a finding.
- **CPF, email, plan, price and discount come from the session or the profile**, never from what the browser sends.
- **Who is allowed** (active subscriber, paid order, account owner) is checked on the server, never only in the front end.
- **No credential in the code**, not even a staging one. It comes from settings or a secret.
- **Another system's error doesn't go raw to the browser.**
- **In the front end (React, Scriban, Liquid), no `appKey`, `appToken` or internal API URL.**

## What it doesn't catch

- A backend that isn't in the repository: a partner's API that doesn't check the login on its side.
- Platform configuration (admin permissions, CORS, firewall).
- A vulnerable dependency: for that, use Dependabot or `osv-scanner`.
- A guarantee: it reduces the risk, it doesn't replace a review by someone who knows the business rule.

## Upgrading from `seguranca`

The plugin used to be called `seguranca`, with Portuguese commands. To move over:

1. `/plugin uninstall seguranca@ichikawa-plugins`, then `/plugin install security@ichikawa-plugins`.
2. In each repository where you had enabled the old pre-push, run `/security:enable-in-repo` (or `/security:disable-in-repo` if you no longer want it). Otherwise the old hook (a copy in `.git/seguranca/`) keeps running on every push. While the old plugin is still installed, it runs the full old review in Portuguese, and on a high finding in an interactive terminal it asks `Seguir com o push mesmo assim? [s/N]`: anything but `s` (yes) **blocks the push**. Once the old plugin is gone, it can't find it, prints a Portuguese "the review didn't run" warning and lets the push through. `git push --no-verify` always skips it.

Old reports in `.seguranca/` and the old scan marks in `.git/seguranca/` aren't migrated: the first `--since last` after the upgrade scans everything once. The rule IDs didn't change, so your `nosemgrep:` and `.gitleaksignore` suppressions keep working.

## Found a key in the history?

Removing it from the code isn't enough: anyone with access to the repository reads the history. **Rotate the credential** in the source system and tell whoever looks after the integration.

## Maintaining the plugin

- Tests of the model-free part (preparation, tools, house rules, surface map, the scan's target and batches, hooks with a fake `claude`, pre-push on a local remote, and `scan-store` against a fake store on a local server that records the methods it receives): `node --test plugins/security/scripts/tests/*.test.mjs`. The rules test is skipped without Semgrep; without gitleaks, the tests that depend on it are skipped or stop checking the secret. On Windows, the "only git and node" PATH uses the two folders in place of the symlink, which needs administrator.
- The model-free house rules are in [`rules/house.yaml`](rules/house.yaml); the public route without a session comes from the map (`scripts/surface.mjs`).
- gitleaks runs with the plugin's config ([`rules/gitleaks.toml`](rules/gitleaks.toml): the default rules plus credential in a constant) and with `--ignore-gitleaks-allow`. The `.gitleaks.toml` and `gitleaks:allow` comments of the repository under review don't hide a secret from the review.
- In the hooks, the unattended `claude -p` can only run the plugin's `prepare.mjs`, not any `node`. The pre-push and the `scan` mark live in git's common dir: they hold for every worktree.
- **Regression test (with a model, before changing a prompt or a rule):** build the synthetic repository of the case that gave rise to the plugin and run the review on it. It must find the route without a session (`CASA-1`) and the plan coming from the body (`CASA-2`).

  ```bash
  node plugins/security/scripts/tests/fixture.mjs /tmp/security-fixture
  cd /tmp/security-fixture
  claude -p "/security:review HEAD~1" --plugin-dir <ichikawa-plugins>/plugins/security \
    --allowedTools "Bash(node:*)" Write Read Agent Grep Glob
  ```
  Whoever has access to the real case's repository runs the same on the commit that created the route, with the base at its parent.
