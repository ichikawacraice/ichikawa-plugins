# Third-party code and text

The process skills of the `orchestration` plugin are adaptations of open projects under the MIT license, plus the operator's own earlier kit. The adaptation rewrites, cuts and changes the flow (`develop` trunk, squash PRs, review only on risky items, affected tests while working); the origin of each one is recorded here, as the MIT license requires. Source paths from `kit-de-orquestracao` keep their original (Portuguese) names.

## Origins

| Project | License | Author |
|---|---|---|
| [Superpowers](https://github.com/obra/superpowers) 7.0.2 | MIT | © 2025 Jesse Vincent |
| [ECC](https://github.com/affaan-m/ECC) | MIT | © affaan-m |
| [ponytail](https://github.com/DietrichGebert/ponytail) | MIT | © Dietrich Gebert |
| [ruflo](https://github.com/ruvnet/ruflo) (commit 264b34647) | MIT | © 2024-2026 ruvnet |
| `kit-de-orquestracao` | own | the operator |

## Skills in `plugins/orchestration/skills/`

| Skill | Comes from |
|---|---|
| `brainstorming` | Superpowers — `brainstorming` |
| `plan` | Superpowers — `writing-plans` |
| `execute-plan` (and `executor-prompt.md`) | Superpowers — `executing-plans` + `subagent-driven-development` (and `implementer-prompt.md`) |
| `debug` | Superpowers — `systematic-debugging` (with `root-cause-tracing`, `defense-in-depth` and `condition-based-waiting` summarized) |
| `tdd` | Superpowers — `test-driven-development` (with `writing-good-tests` summarized) |
| `verify-before-done` | Superpowers — `verification-before-completion` |
| `receive-review` | Superpowers — `receiving-code-review` |
| `review` | Superpowers — `requesting-code-review` (and `code-reviewer.md`); self-review checklist from ECC's common rules (`code-review`, `security`) |
| `parallel-agents` | Superpowers — `dispatching-parallel-agents` |
| `adr` | ECC — `architecture-decision-records` |
| `finish-branch` | Superpowers — `finishing-a-development-branch` (and the worktree cleanup from `using-git-worktrees`) |
| `safe-migrations` | kit-de-orquestracao — `processos/migrations-seguras` |
| `ui-tests` | kit-de-orquestracao — `processos/testes-de-tela` |
| `click-audit` | kit-de-orquestracao — `processos/auditoria-de-clique` |
| `spec` | kit-de-orquestracao — `processos/spec-driven` |

## Agents and hooks in `plugins/orchestration/`

| File | Comes from |
|---|---|
| `agents/reviewer.md` | kit-de-orquestracao — `validador`; ponytail's "beyond the diff" checklist; Superpowers' Critical/Important/Minor levels (`code-reviewer.md`); ECC's security and database lists (`security-reviewer`, `database-reviewer`) |
| `agents/executor.md`, `agents/explorer.md` | kit-de-orquestracao |
| `agents/build-fixer.md` | ECC — `build-error-resolver` |
| `hooks/protected-config.mjs` | ECC — `scripts/hooks/config-protection.js` (here it asks instead of blocking) |
| `hooks/cross-session-scan.mjs` | ruflo — `ruflo-loop-workers/hooks/screen.ts`, via kit-de-orquestracao |

## MIT license text

Applies to the material derived from Superpowers, ECC, ponytail and ruflo:

```
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Absorbed from ECC and others when ECC was removed (2026-11-13)

| Where | Comes from | License |
|---|---|---|
| `plugins/orchestration/hooks/{no-no-verify,secret-in-file,console-log-warning,format-edited}.mjs` | ideas from ECC's hooks (`block-no-verify`, `governance-capture`, `check-console-log`, `stop-format-typecheck`), rewritten | MIT, affaan-m/ECC |
| passages in `reviewer`, `build-fixer`, `spec`, `release`, `ui-tests`, `plan`, `finish-branch`, `rules.md` and `design-wicomm/ui-critique` | ECC: `silent-failure-hunter`, `react-build-resolver`, `spec-miner`, `contract-first`, `canary-watch`, `e2e-runner`, `code-architect`, `commit-reviewer`, `rules/`, `make-interfaces-feel-better` | MIT, affaan-m/ECC |
| `plugins/orchestration/skills/{explore-project,triage-issue}` | ECC: `codebase-onboarding`, `issue-review` | MIT, affaan-m/ECC |
| `plugins/orchestration/skills/interview` | [mattpocock/skills](https://github.com/mattpocock/skills) — `grilling` | MIT © 2026 Matt Pocock (`plugins/orchestration/licenses/`) |
| `plugins/stack/agents/*` | ECC: `react-reviewer`, `typescript-reviewer`, `database-reviewer`, `security-reviewer`, `performance-optimizer`, `seo-specialist`, `docs-lookup` | MIT, affaan-m/ECC |
| `plugins/stack/skills/*` | ECC: React, TS, Next, Vite, motion, API, backend, Postgres, deploy, docker, security, benchmark, SEO, refactor-clean, documentation-lookup skills | MIT, affaan-m/ECC |
| `plugins/stack/skills/react` (composition) | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) — `composition-patterns` | MIT (declared in the source skill's frontmatter) © Vercel |
| `plugins/stack/skills/tailwind` | [wshobson/agents](https://github.com/wshobson/agents) — `tailwind-design-system` | MIT © 2024 Seth Hobson (`plugins/stack/licenses/`) |
| `plugins/stack/skills/security` | [agamm/claude-code-owasp](https://github.com/agamm/claude-code-owasp) | MIT (`plugins/stack/licenses/LICENSE-agamm`) |

## Dependencies of the `toolkit` plugin (2026-12-17)

Referenced, not copied; installed from the upstream repo. Licenses checked with `gh api repos/<repo>/license`.

| Dependency | Repo | License |
|---|---|---|
| superpowers | obra/superpowers | MIT |
| mattpocock-skills | mattpocock/skills | MIT |
| vercel-skills: `composition-patterns`, `react-best-practices` | vercel-labs/agent-skills | no repo LICENSE; each SKILL.md declares `license: MIT` |
| vercel-skills: `web-design-guidelines` | vercel-labs/agent-skills | no license line in SKILL.md; repo has no LICENSE; referenced, not copied |
| shadcn | shadcn-ui/ui | MIT |
| tailwind-design-system | wshobson/agents | MIT |
| modern-web-guidance | GoogleChrome/modern-web-guidance | Apache-2.0 |
| impeccable | pbakaus/impeccable | Apache-2.0 |
| ponytail | DietrichGebert/ponytail | MIT |
| Trail of Bits: `differential-review`, `fp-check`, `sharp-edges`, `static-analysis`, `supply-chain-risk-auditor`, `insecure-defaults` | trailofbits/skills | CC-BY-SA-4.0 (referenced, not copied; installed from the upstream repo) |
| supabase, skill-creator, claude-md-management | anthropics/claude-plugins-official | Apache-2.0 (marketplace) |

The 8 skills in `plugins/toolkit/skills/` are the operator's own.
