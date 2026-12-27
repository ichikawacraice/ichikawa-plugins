# Third-party code and text

What in this repository is adapted from open projects, as the MIT license requires. Skills and hooks that left the kit are in the git history (before 2026-12-27). Source paths from `kit-de-orquestracao`, the operator's own earlier kit, keep their original (Portuguese) names.

## Origins

| Project | License | Author |
|---|---|---|
| [Superpowers](https://github.com/obra/superpowers) 7.0.2 | MIT | © 2025 Jesse Vincent |
| [ECC](https://github.com/affaan-m/ECC) | MIT | © affaan-m |
| [ponytail](https://github.com/DietrichGebert/ponytail) | MIT | © Dietrich Gebert |
| `kit-de-orquestracao` | own | the operator |

## What came from where

| File in `plugins/toolkit/` | Comes from |
|---|---|
| `agents/reviewer.md` | kit-de-orquestracao — `validador`; ponytail's "beyond the diff" checklist; Superpowers' Critical/Important/Minor levels (`code-reviewer.md`); ECC's security and database lists (`security-reviewer`, `database-reviewer`) and `silent-failure-hunter` |
| `agents/executor.md` | kit-de-orquestracao |
| `skills/triage-issue` | ECC — `issue-review` |
| `skills/safe-migrations` | kit-de-orquestracao — `processos/migrations-seguras` |
| `skills/ui-tests` | kit-de-orquestracao — `processos/testes-de-tela`; passages from ECC's `e2e-runner` |
| `skills/click-audit` | kit-de-orquestracao — `processos/auditoria-de-clique` |
| `skills/delivery-flow` | Superpowers — `finishing-a-development-branch`; ECC — `commit-reviewer`, `canary-watch` |

`plugins/design-wicomm/skills/ui-critique` has passages from ECC's `make-interfaces-feel-better`; the rest of that plugin is in its own [`THIRD-PARTY.md`](../plugins/design-wicomm/THIRD-PARTY.md).

## MIT license text

Applies to the material derived from Superpowers, ECC and ponytail:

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

## Dependencies of `skill-packs`

Referenced, not copied; installed from the upstream repo. Licenses checked with `gh api repos/<repo>/license` on 2026-12-17.

| Dependency | Repo | License |
|---|---|---|
| mattpocock-skills | mattpocock/skills | MIT |
| vercel-skills: `composition-patterns`, `react-best-practices` | vercel-labs/agent-skills | no repo LICENSE; each SKILL.md declares `license: MIT` |
| vercel-skills: `web-design-guidelines` | vercel-labs/agent-skills | no license line in SKILL.md; repo has no LICENSE; referenced, not copied |
| shadcn | shadcn-ui/ui | MIT |
| tailwind-design-system | wshobson/agents | MIT |
| impeccable | pbakaus/impeccable | Apache-2.0 |
| supabase | anthropics/claude-plugins-official | Apache-2.0 (marketplace) |
