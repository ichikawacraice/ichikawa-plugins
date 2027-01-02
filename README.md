# ichikawa-plugins

[![Sponsor](https://img.shields.io/badge/Sponsor-%E2%9D%A4-ea4aaa?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/ichikawacraice) [![Pix](https://img.shields.io/badge/Pix-QR%20code-32bcad?logo=pix&logoColor=white)](#support-the-project)

**Helper skills for Claude Code that work the same on your machine and in a claude.ai project thread.**

The kit adds what Claude doesn't bring: our delivery flow, test strategy, safe migrations, a security review without CI, Wicomm's design system, and the skill packs we like (Matt Pocock, Impeccable, Vercel, shadcn, Tailwind, Supabase). It has **no orchestration and no Claude Code hooks**: splitting work into threads, questions and following pull requests belong to claude.ai projects, and nothing in the kit runs unless you or Claude call it.

---

## Contents

- [The plugins](#the-plugins)
- [`toolkit`: process skills](#toolkit)
- [`skill-packs`: the packs](#skill-packs)
- [`design-wicomm`: Wicomm's internal design system](#design-wicomm)
- [`security`: security review and repository scan](#security)
- [Install and update](#install-and-update)
- [Using it in claude.ai threads](#using-it-in-claudeai-threads)
- [Setting up a new project](#setting-up-a-new-project)
- [Upgrading from the kit with orchestration](#upgrading-from-the-kit-with-orchestration)
- [Using it on Windows](#using-it-on-windows)
- [Developing the kit](#developing-the-kit)
- [Support the project](#support-the-project)

---

## The plugins

| Plugin | What it is | Where to enable |
|---|---|---|
| [`skill-packs`](#skill-packs) | One install for `toolkit`, `security` and the packs | on the account |
| [`toolkit`](#toolkit) | Our process skills, plus the `reviewer` and `executor` agents | comes with `skill-packs` |
| [`security`](#security) | Security review of a diff, a repository or a published store | comes with `skill-packs` |
| [`design-wicomm`](#design-wicomm) | Design system for **Wicomm-internal** React apps | only in the internal projects |

A command that takes options shows them in the `/` menu, at the start of its description: `[saida|entrada owner/repo]` for `/toolkit:handoff`. `|` separates alternatives; `[ ]` is not typed.

---

<a id="toolkit"></a>
## `toolkit`: process skills

| Skill | When |
|---|---|
| `delivery-flow` | Branch, PR into `develop` by squash, release `develop` → `main` with your ok. Works with `gh pr` on the machine and `gh api` in a thread. |
| `lean-tests` | What runs on each PR and what runs only at the release, so tests stop being the bottleneck. |
| `ui-tests` | Tests of React screens. |
| `safe-migrations` | A database change that can't lose data or stop the app. |
| `click-audit` | Goes through every button and state change of a screen looking for the dead one. |
| `performance`, `technical-seo` | Measure first, then fix. |
| `google-cloud` | Deploy and operate on Google Cloud. |
| `codex-images` | Generates art and images with Codex on your Mac, on the ChatGPT plan: prompt with an approved reference, small batches, review. Mac only; a cloud thread asks the Mac for the image. |
| `triage-issue` | Checks an issue against the code and drafts the reply; publishes nothing on its own. |
| `close-finished-threads` | In a claude.ai project thread, always on: resolves the thread when nothing is pending; otherwise the title says what is missing and from whom, and a pending approval becomes a question in the project chat. |
| `handoff` (`saida`, `entrada owner/repo`) | Leaving for another claude.ai account and coming back: saves the state of the project and its threads to the `handoff` branch, and rebuilds the project from it. |

Agents: `reviewer` (read only, for a risky change) and `executor` (writes the code of an already closed plan). Details and Codex: [`plugins/toolkit/README.md`](plugins/toolkit/README.md).

---

<a id="skill-packs"></a>
## `skill-packs`: the packs

Ships nothing of its own; it depends on `toolkit`, `security`, `mattpocock-skills` (design, domain, `tdd`, `diagnosing-bugs`, `grill-me`, `research`…), `impeccable`, `vercel-skills`, `shadcn`, `tailwind-design-system` and `supabase`. The list with sources: [`plugins/skill-packs/README.md`](plugins/skill-packs/README.md).

---

<a id="design-wicomm"></a>
## `design-wicomm`: Wicomm's internal design system

> **Internal use.** This plugin carries the Wicomm brand, which is not licensed. It is enabled only in the `.claude/settings.json` of Wicomm-internal projects, never on the account or in a client app.

```json
{ "enabledPlugins": { "design-wicomm@ichikawa-plugins": true } }
```

**What it does.** Keeps internal React apps looking the same: the **base** says how a screen looks and what goes where, the **designer** designs before the code, the **critic** scores it afterwards, and scripts measure how far an app strays from the standard.

### The base everything follows

Base 1.8.0, with the `#FF004B` brand, copied from the atelier (the plugin pins the commit and a test checks the copy).

| Document | What it defines |
|---|---|
| [`DESIGN.md`](plugins/design-wicomm/base/DESIGN.md) | **How it looks:** brand, color (the hue answers *"what does this ask of you?"*), typography, density, layout and rhythm, motion. |
| [`ANATOMY.md`](plugins/design-wicomm/base/ANATOMY.md) | **What goes where:** six principles (one screen, one task; the canvas is sacred; data without an action is noise; a token or it doesn't exist…), the **shell** (sidebar, page top, content), the **five screen archetypes** (List, Desk, Editor, Entry, Form), where each message lives, the kit component for each function, weight and hierarchy, the seven states of each region and what moves. |
| [`CONVENTIONS.md`](plugins/design-wicomm/base/CONVENTIONS.md) | **How the code holds up both:** no loose values, view state in the URL, forms, interface copy, how a guard is written and the process for a screen (*whoever designs doesn't judge*, *the score is the gate*). |

Each rule has a code (`PRIN-01`, `ARQ-01`, `COR-12`, `CONV-19`) and the format **Rule · Why · Check**. The project picks the **density**: `instrumento` (instrument) for people who operate all day, `site` for occasional use.

### Commands

| Command | When |
|---|---|
| `/design-wicomm:new [front folder]` | **New app.** Short interview (becomes `design/PRODUCT.md` and the density), stamps the base into `design/`, writes `design/design-system.json`, enables the plugin and the `@wicomm` registry, and takes the **first screen through the designer and the critic**. |
| `/design-wicomm:audit [root] [front folder]` | **Existing app.** Measures, read only, the drift (literal colors, arbitrary values, fonts, radii, icons, animation), classifies each route into an archetype, maps the components to the registry ones and scores each screen. |
| `/design-wicomm:standardize [audit]` | Turns the audit into a plan of slices, each a PR that doesn't change logic: entering the system, Tailwind v4, tokens with a bridge, primitives, shell, screen by screen by archetype, removing the bridge. |
| `/design-wicomm:status` | System version in the project, drift from the base and the components, and the average of the latest critiques. |
| `/design-wicomm:update` | Moves the project to the current version: three-way merge of the base, tokens and installed components. |
| `/design-wicomm:ai-bar [app id]` | Installs the Wicomm AI bar from the registry in a Wicomm Station app. |

### The process for a new screen (and the review)

1. **Designer** (`designer` agent, Opus): before the code, does the screen's architecture review (the task, the inventory with the decision each piece of data drives, the archetype, the hierarchy, where each message lives, the kit components, the states) and saves it in `docs/design/revisoes`. It specifies; it doesn't implement.
2. **Code** with the registry components: the `kit-component` skill finds the component by function and installs it with `npx shadcn add @wicomm/<component>`. A component that doesn't exist becomes a proposal to the registry, not a workaround on the screen.
3. **Critic** (`ui-critic` agent, Opus, in a separate context): judges on six axes (hierarchy, density, consistency, visual noise, clarity of the primary action, adherence to DESIGN and ANATOMY), plus *site feel* at site density. Returns at most 5 problems, each with where and the fix. **The score is the gate:** from 24/30 (28/35 for site) up and with no high caveat, the screen is cleared. Mandatory on a new screen and optional when adjusting an existing one.

Other skills: `accessibility` (AA, contrast measured in both themes, keyboard, screen reader), `ui-copy` (button, error, empty, confirmation), `apply-theme` (colors, Archivo font, logo and `@wicomm` prefix) and the `pattern-auditor` agent. The plugin has no hooks: the process above is asked for by the skills, or by you.

### When to use it and when not to

- ✅ **Wicomm-internal** React app, dashboard or system, new or existing.
- ⛔ Client app or anything outside the company: the brand is not licensed.
- ⛔ FastStore or Wake store: not the target of `new-project`.

Configuration and tests: [`plugins/design-wicomm/README.md`](plugins/design-wicomm/README.md).

---

<a id="security"></a>
## `security`: security review and repository scan

Runs on the developer's machine or in a cloud thread, in any repository (GitHub, Bitbucket, Wake's git), without CI, without commenting on the client's repository and without ever running the client's code.

| Command | What it reads | When |
|---|---|---|
| `/security:review [level] [base]` | your branch's diff | before the PR; also on `git push` where you turned on `/security:enable-in-repo` |
| `/security:scan [level] [scope]` | the whole repository, or what changed (`--since last\|<date>\|<sha>`, `--commits N`) | joining a project, before an important deploy, from time to time |
| `/security:scan-store <url>` | the published store: the HTML and JS sent to the browser, plus a read-only GET/OPTIONS check of every API it cites | after a deploy, when taking over a store |

- **Levels:**
  - `light`: rules plus a Sonnet read of what they flag;
  - `medium`, the default: Sonnet per batch, and Opus confirms;
  - `deep`: Opus throughout, plus a context map and a variant hunt.
- **Before any model:**
  - gitleaks, plus TruffleHog to tell whether a key still works;
  - the house rules in Semgrep;
  - an attack-surface map: public route × session check;
  - osv-scanner for dependencies.

  The first run offers to install these tools.
- **The report** goes to the chat and to `.security/` inside the repository. It has tables of findings by severity (🔴🟠🟡⚪), attack surface, secrets and dependencies, and it never prints a secret's value.

**Full guide: [`plugins/security/README.md`](plugins/security/README.md)**. It covers install, each level, the scopes, the optional pre-push, how to read the report, the house rules and what the plugin does not catch.

---

## Install and update

```bash
claude plugin marketplace add anthropics/claude-plugins-official   # supabase
claude plugin marketplace add pbakaus/impeccable
claude plugin marketplace add ichikawacraice/ichikawa-plugins
claude plugin install skill-packs@ichikawa-plugins   # toolkit + security + every pack
```

If `claude plugin list` shows `skill-packs` as failed to load on a first install, install the dependency it names. `design-wicomm` doesn't go on the account: it is enabled in the internal project's `.claude/settings.json` (see [above](#design-wicomm)).

**Updating** after a release:

```bash
claude plugin marketplace update ichikawa-plugins
claude plugin update toolkit@ichikawa-plugins   # and each plugin that changed
```

Or turn on auto-update: `/plugin` > Marketplaces > `ichikawa-plugins` > Enable auto-update. A session that was already open only picks up the new version when restarted. There is no `version` in `plugin.json`: the version is the commit on `main`.

---

## Using it in claude.ai threads

A thread runs in a cloud container, not on your machine, so it doesn't read `~/.claude`. It gets:

- **the plugins enabled on your claude.ai account:** add this marketplace and enable `toolkit`, `security`, and the packs you want at [claude.ai/customize/plugins](https://claude.ai/customize/plugins);
- **what is in the repository:** `CLAUDE.md` and `.claude/` skills, agents and commands. Hooks, permissions and environment variables of `.claude/settings.json`, and `.mcp.json`, don't apply there.

Tests, typecheck and build run in the container. A thread opened through Remote Control is the exception: it runs on your machine.

### Continuing in another account

A project doesn't move between claude.ai accounts, so `toolkit:handoff` carries it through the repository, on a `handoff` branch that never merges:

1. **Leaving:** in the project's main chat, type `/toolkit:handoff saida`, or just ask for "handoff de saída". You get a prompt to copy.
2. **Arriving:** in the other account, connect GitHub, create a project with the same repository and paste the prompt (with the kit already installed there, `/toolkit:handoff entrada <owner>/<repo>` does the same). Claude rebuilds the rest and lists what only you can do.

The cloud environment (name, repositories, network, setup script, variables) is copied too, and recreated identical, but it never goes to the branch: it stays in `~/Developer/handoff/<repo>/` on your machine, with the variables already filled in. What is left for you: approve the environment, paste the variables file once if it holds a secret, and add the network secrets, which nobody can read again after saving. In a public repository, the project's instructions and memory stay there too.

---

## Setting up a new project

1. **`CLAUDE.md` at the root, short:** what the project is; the trunk (`develop`) and who may push `main`; the affected-tests, typecheck and full-gate commands; what must not be touched. It is the one file every session reads, on the machine and in the cloud.
2. **Tests that fit a thread:** a command for the affected tests under about a minute (`toolkit:lean-tests`), with no dependency on something only your machine has.
3. **Cloud environment:** in the project's environment settings, a setup script that installs dependencies, the network hosts the project needs, and the secrets of a **test** environment, never production.
4. **`.claude/settings.json`** only for what differs from the account: a pack to turn off, or `design-wicomm` in a Wicomm-internal app.
5. **The claude.ai project:** attach the repository, and in the instructions say only what `CLAUDE.md` doesn't (the language to answer in, what needs your ok).

---

## Upgrading from the kit with orchestration

On 2026-12-27 `orchestration` and `prompt-bar` were removed (orchestrator, owners, away mode, question queue, Inari integration, bar and theme), along with every hook, superpowers, Trail of Bits, `modern-web-guidance`, `chrome-devtools-mcp`, `skill-creator` and `claude-md-management` as dependencies.

```bash
claude plugin uninstall skill-packs@ichikawa-plugins      # first: it holds the old dependencies
claude plugin uninstall orchestration@ichikawa-plugins
claude plugin uninstall prompt-bar@ichikawa-plugins
claude plugin marketplace update ichikawa-plugins
claude plugin install skill-packs@ichikawa-plugins
claude plugin list                                       # uninstall what is left of the packs above
```

| Was | Now |
|---|---|
| `orchestration:reviewer`, `orchestration:executor`, `orchestration:triage-issue` | `toolkit:reviewer`, `toolkit:executor`, `toolkit:triage-issue` |
| orchestrator, owner, away, `questions` | claude.ai project threads |
| `superpowers:test-driven-development` | `mattpocock-skills:tdd` |
| `superpowers:systematic-debugging` | `mattpocock-skills:diagnosing-bugs` |
| `superpowers:finishing-a-development-branch` | `toolkit:delivery-flow` |
| `plugins/toolkit/bin/codex.mjs` | `plugins/toolkit/scripts/codex.mjs` |

In your projects, look for the old names in `CLAUDE.md`, `AGENTS.md` and `.claude/`. The state in `~/.claude/ichikawa` is no longer read and can be deleted.

---

## Using it on Windows

The skills and scripts run on macOS, Linux and Windows 10/11 with Node.js and Git for Windows on PATH.

- **`security` tools:** `winget install --id Gitleaks.Gitleaks -e`, `winget install --id Google.OSVScanner -e`, `pip install semgrep`. TruffleHog is not on winget: download the Windows release and put `trufflehog.exe` on PATH.
- **Line endings:** `.gitattributes` keeps every text file in LF; the scripts depend on it.
- **Running the gate:** use Git Bash. Windows PowerShell 5.1 turns a native program's stderr into errors and can report a failure that didn't happen.

---

## Developing the kit

- Branch from `origin/develop`, PR to `develop` by squash. `main` is what machines install; the release goes out right after each merged PR.
- The full gate (there is no CI in this repository):

```bash
node --test plugins/toolkit/tests/*.test.mjs
node --test plugins/design-wicomm/scripts/tests/*.test.mjs
node --test plugins/security/scripts/tests/*.test.mjs
```

- Validate a plugin: `claude plugin validate plugins/<name>`. No hooks and no top-level `bin/`: claude.ai refuses the second.
- Release: with the gate green, a PR from `develop` to `main`, merged with a merge commit, never a direct push: claude.ai accounts don't sync on a direct push. Steps in [`CLAUDE.md`](CLAUDE.md#release-after-every-pr).

---

## Support the project

If this project helps you, you can support the work:

- **GitHub Sponsors:** [github.com/sponsors/ichikawacraice](https://github.com/sponsors/ichikawacraice) (card, from any country; one-time or monthly).
- **Pix (Brazil):** random key `958e7deb-7a3b-4ebe-a67d-814492f398b7`.

  <img src="docs/images/pix-qr.png" alt="Pix QR code for the key 958e7deb-7a3b-4ebe-a67d-814492f398b7, open amount" width="180">

  Pix copy and paste: `00020126580014br.gov.bcb.pix0136958e7deb-7a3b-4ebe-a67d-814492f398b75204000053039865802BR5905INARI6009SAO PAULO62070503***6304B6AD`

Any amount helps. Thank you! 🧡

## License

MIT ([LICENSE](LICENSE)). Third-party material is listed in [`docs/third-party.md`](docs/third-party.md) and in [`plugins/design-wicomm/THIRD-PARTY.md`](plugins/design-wicomm/THIRD-PARTY.md). The Wicomm brand is not licensed.
