# stack

The company stack knowledge in a single plugin: React/TypeScript, Next.js, Node, Supabase/Postgres and Google Cloud. Reference skills, reviewer agents and Context7 to read current documentation instead of relying on memory. No gate and no minimum coverage: it is reference material. Skills and agents are written in Portuguese.

## What's included

### Skills

| Skill | What for |
|---|---|
| `stack:google-cloud` | Google Cloud: service accounts, ADC/WIF, Secret Manager, triggers, logs, Cloud SQL, cost |
| `stack:react` | Hooks, components, Server/Client Components, rendering |
| `stack:typescript` | Types, async, errors, validation at the edge |
| `stack:nextjs` | App Router, data, cache, metadata, routes |
| `stack:vite` | Configuration, build, plugins and Vite pitfalls |
| `stack:animacao` | Interface motion without a performance cost |
| `stack:tailwind` | Tailwind and design systems |
| `stack:api` | Next/Node routes: status, error envelope, pagination, N+1, transaction, cache |
| `stack:postgres` | Indexes, RLS, types, queries, diagnosis (migrations belong to `orquestracao:migrations-seguras`; Supabase to the `supabase@claude-plugins-official` plugin) |
| `stack:deploy` | GitHub Actions, Node Dockerfile, compose with Postgres, health check, Cloud Run, rollback |
| `stack:seguranca` | Checklist while writing code: secrets, input, authn/authz, RLS, payment, OWASP 2025 |
| `stack:desempenho` | Measure before optimizing; Web Vitals, latency and bundle targets |
| `stack:seo-tecnico` | Indexing, canonical, sitemap, product JSON-LD, metadata |
| `stack:codigo-morto` | Find and delete unused code, in steps with tests |
| `stack:docs-atuais` | Look up current docs through Context7; fall back to the web |

### Agents

| Agent | Role |
|---|---|
| `stack:google-cloud` | Google Cloud: service accounts, ADC/WIF, Secret Manager, triggers, logs, Cloud SQL, cost |
| `stack:revisor-react-ts` | Reviews React and TypeScript in the diff |
| `stack:revisor-banco` | Reviews SQL, schema, indexes, RLS and migrations |
| `stack:seguranca` | Hunts vulnerabilities in the diff or the project |
| `stack:desempenho` | Finds bottlenecks in slow code, with measurements |
| `stack:seo` | Audits the technical SEO of a page or the site |
| `stack:docs` | Answers library questions with current docs (Context7) |

### MCP

`.mcp.json` registers the `context7` server (`npx -y @upstash/context7-mcp`). The first time, Claude Code asks you to approve the server. The Context7 API key is optional (it only raises the usage limit); don't put it in `.mcp.json`.

## Requirements

- Node 20.18.1 or newer and `npx` (the `@upstash/context7-mcp` package requires `node >= 20.18.1`) and internet access for Context7.
- For the Google Cloud examples in `stack:deploy`: `gcloud` installed and authenticated. Nothing runs by itself; the commands are for you or the session to run with the operator's ok.
- The `orquestracao@ichikawa-plugins` and `supabase@claude-plugins-official` plugins complete what the skills point to, but are not required.

## Sources and licenses

Adaptations in Portuguese (PT-BR), rewritten and trimmed for this stack. Each file says where it came from on its last line.

| Source | License | Where |
|---|---|---|
| `stack:google-cloud` | Google Cloud: service accounts, ADC/WIF, Secret Manager, triggers, logs, Cloud SQL, cost |
| [ECC](https://github.com/affaan-m/ECC) (affaan-m) | MIT | basis of almost all skills and agents |
| [claude-code-owasp](https://github.com/agamm/claude-code-owasp) (agamm) | MIT | `stack:seguranca`, license in [`licencas/LICENSE-agamm`](licencas/LICENSE-agamm) |
| Vercel Labs `react-best-practices` (via ECC `react-performance`) | MIT | `stack:desempenho` and, for the React rules, `stack:react` |
| Supabase Agent Skills (via ECC `postgres-patterns`) | MIT | `stack:postgres` |
| [Context7](https://github.com/upstash/context7) (Upstash) | MIT | MCP server used by `.mcp.json`; not redistributed here |

The rest is MIT, like the rest of the marketplace (see [`docs/terceiros.md`](../../docs/terceiros.md)).
