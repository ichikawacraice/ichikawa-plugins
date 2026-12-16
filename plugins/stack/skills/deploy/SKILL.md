---
name: deploy
description: Pipeline and delivery — GitHub Actions (lint, typecheck, test, build), health check, rollback, multi-stage Dockerfile for Node, dev docker compose with Postgres, environment variables validated at startup, Cloud Run on Google Cloud (revisions, traffic, secrets) and a production checklist. Use when setting up or changing a CI/CD workflow, containerizing a Node/Next app, running a local database, planning a rollback, or checking whether something is ready to go to production.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Deploy

The branch flow and the release (`develop` → `main`) belong to `orquestracao:release`. Here: how the app is packaged, verified and rolled back.

## Strategy

| Strategy | When | Cost |
|---|---|---|
| Rolling (default) | backward-compatible change | two versions coexist during the switch |
| Blue-green | critical service, instant rollback | doubled infrastructure during the switch |
| Canary (% of traffic) | risky change, high traffic | needs traffic splitting and watching metrics |

In any of them, **two versions of the code coexist**: the migration and the API contract must work for both the old and the new one (`orquestracao:migrations-seguras`).

## GitHub Actions (CI)

```yaml
name: CI
on:
  pull_request:
  push:
    branches: [develop, main]

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npm run lint
      - run: npm run typecheck
      - run: npm test
      - run: npm run build
```

- `actions/*` versions change: check the current one in the docs (`stack:current-docs`) or the action's repository before copying.
- `npm ci` (uses the lockfile), never `npm install`, in CI. Package manager cache through `setup-node`.
- Secrets only in `secrets.*` / `environment`; never in `run:` or in a log. The deploy job uses `environment: production` to get its own approval and secrets.
- `concurrency` with `cancel-in-progress` avoids pipelines piling up on the same branch.

## Multi-stage Dockerfile (Node)

```dockerfile
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -g 1001 -S app && adduser -S app -u 1001 -G app
COPY --from=build --chown=app:app /app/node_modules ./node_modules
COPY --from=build --chown=app:app /app/dist ./dist
COPY --from=build --chown=app:app /app/package.json ./
USER app
EXPOSE 8080
CMD ["node", "dist/server.js"]
```

- Pinned image tag (`node:22-alpine`, not `latest`); non-root user; dependencies first (layer cache); only production dependencies in the final image.
- Next.js: with `output: 'standalone'` the final image copies `.next/standalone`, `.next/static` and `public`; see the example for the project's version in `stack:current-docs`.
- `.dockerignore`: `node_modules`, `.git`, `.env*`, `dist`, `.next`, `coverage`, `*.log`. Without it, the `.env` ends up in the image.
- Never a secret in `ENV`/`ARG`/an image layer: inject it at runtime.

## Dev compose with Postgres

```yaml
services:
  db:
    image: postgres:16-alpine
    ports: ["5432:5432"]
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres     # local dev only
      POSTGRES_DB: app_dev
    volumes: [pgdata:/var/lib/postgresql/data]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      timeout: 3s
      retries: 5
volumes:
  pgdata:
```

- A project with Supabase: prefer `supabase start` (brings Auth, Storage and the same Postgres version) over setting it up by hand.
- Running the app in a container in dev is optional; often the database in compose and `npm run dev` on the host is enough (faster, native HMR).
- `depends_on` with `condition: service_healthy` so the app waits for the database. The dev compose doesn't go to production.

## Health check

```typescript
// GET /health — cheap, touches no dependency: it answers "is the process alive"
export const GET = () => Response.json({ status: 'ok' });
```

If you want a `/ready` that tests the database (`select 1`), return `503` when it fails and do **not** use it as the liveness probe: the database being down is no reason to restart the app. No PII in the response.

## Environment variables

Validate at startup and fail early:

```typescript
import { z } from 'zod';
export const env = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']),
  DATABASE_URL: z.string().url(),
  PORT: z.coerce.number().default(8080),
}).parse(process.env);
```
In Next, only `NEXT_PUBLIC_*` goes to the browser, and it is inlined **at build time**: changing the value requires a new build. Nothing secret with that prefix.

## Cloud Run (Google Cloud)

Commands checked against the local `gcloud` (`gcloud run … --help`); region and project via `--region` / `gcloud config`.

```bash
# deploy from source (Cloud Build builds the image) or from an Artifact Registry image
gcloud run deploy my-service --source . --region southamerica-east1
gcloud run deploy my-service --image REGION-docker.pkg.dev/PROJECT/REPO/IMG:TAG --region REGION

# new revision with no traffic, with a test URL by tag; then switch it on
gcloud run deploy my-service --image … --no-traffic --tag candidate
gcloud run services update-traffic my-service --to-tags=candidate=100        # or --to-revisions=REV=10,OLD_REV=90 for a canary

# rollback: send traffic back to an earlier revision
gcloud run revisions list --service my-service
gcloud run services update-traffic my-service --to-revisions=GOOD_REVISION=100

# Secret Manager secret as a variable
gcloud run deploy my-service --set-secrets=DATABASE_URL=secret-name:latest
```

- The container **listens on the port in the `PORT` variable** (Cloud Run's default is 8080); don't hardcode another one.
- Each deploy creates an immutable revision: rollback is redirecting traffic, not rebuilding. That's why you keep the old revisions.
- `--min-instances` above 0 avoids cold starts, at the cost of paying for an idle instance; decide based on measured latency.
- A production deploy, a traffic change and a new secret belong to the operator (`orquestracao:release`): the agent prepares the command and waits for the ok.

## Rollback

- [ ] The previous version is still available (Cloud Run revision, image tagged with the commit)
- [ ] The migration that went with it is backward-compatible: the old code runs against the new database
- [ ] A feature flag can turn the new thing off without a deploy
- [ ] An error-rate alert is configured
- [ ] The rollback was rehearsed outside production

## Before going to production

- Tests and build green in CI; no secret in the code or the image
- Variables documented and validated at startup; `/health` responds
- Structured logging (JSON), no PII; errors go somewhere someone sees them
- CPU/memory and instance limits set; HTTPS everywhere; CORS only for the origins needed
- Migration tested with a volume close to the real one; rollback plan written down

Source: adapted from affaan-m/ECC (MIT) — `deployment-patterns` and `docker-patterns`.
