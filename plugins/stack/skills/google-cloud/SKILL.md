---
name: google-cloud
description: Google Cloud for Node/TS apps — a dedicated service account and least privilege, local ADC and Workload Identity Federation in GitHub Actions (no JSON key), Secret Manager on Cloud Run (--set-secrets vs --update-secrets, pinned version), Artifact Registry, Cloud Run jobs and functions, who can invoke (allUsers vs run.invoker, organization policy), Cloud Scheduler and Pub/Sub with OIDC, structured logs, Cloud SQL and cost (min-instances, a budget that only alerts). Use when setting up a project, permission, secret, authentication, scheduled trigger or queue on GCP, when investigating a 403/permission denied, a log that doesn't show up, or a high bill. For the deploy itself (revision, traffic, rollback), use the deploy skill.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Google Cloud

Complements the `deploy` skill (which covers `gcloud run deploy`, traffic by tag/revision and rollback): this one holds **identity, secrets, triggers, logs and cost**. Flags change; before pinning a command, check `gcloud <command> --help` or the docs at `docs.cloud.google.com`. Nothing here runs on its own: a command that creates something, changes a permission or spends money goes through the operator's ok.

## Project and region

- `gcloud config set project ID` and a default region; for a store in Brazil, `southamerica-east1` (São Paulo, Tier 2 price band on Cloud Run). Check that the product you'll use exists in the region before choosing.
- One project per environment (`-dev`, `-prod`) separates permissions, quota and billing.

## Identity: who the service is

- Without `--service-account`, Cloud Run runs as the default Compute account (`NUMBER-compute@developer.gserviceaccount.com`). Depending on the organization policy, it may have **Editor** on the whole project.
- Make **one service account per service**, with only the roles it needs, and pass `--service-account` at deploy:

```bash
gcloud iam service-accounts create store-api --display-name="Store API"
gcloud projects add-iam-policy-binding PROJECT \
  --member="serviceAccount:store-api@PROJECT.iam.gserviceaccount.com" \
  --role="roles/cloudsql.client"
```

- A role on the **resource** (a secret, a bucket) is better than on the project when the command allows it.
- 403 / `PERMISSION_DENIED`: find out **which identity** made the call (the service's, the Scheduler's, yours) before granting a role; don't solve it with Editor/Owner.

## Keyless authentication

- **Local:** `gcloud auth application-default login` creates the *Application Default Credentials*; the `@google-cloud/*` libraries find them on their own. On Cloud Run, the same libraries use the service's service account, with no extra code.
- **Service account JSON key: avoid it.** It leaks into repositories, logs and old machines, and it doesn't expire.
- **GitHub Actions:** Workload Identity Federation with `google-github-actions/auth` (`workload_identity_provider` + `service_account`) and `permissions: id-token: write` on the job. No long-lived secret in GitHub.

## Secrets (Secret Manager)

- The runtime service account needs `roles/secretmanager.secretAccessor` (on the secret); without it, the deploy fails.
- As a variable: `--set-secrets=DATABASE_URL=db-url:3`. **`--set-secrets` replaces all secrets already configured**; to add one without removing the others, `--update-secrets`.
- A variable is read **when the instance starts**: the docs recommend a **pinned version** (`:3`) instead of `:latest`, so you know what is running and change it with a new deploy. As a file (volume), always the newest version: `--update-secrets=/secrets/key=secret-name:latest`.
- Never a secret in `--set-env-vars`, the Dockerfile, `cloudbuild.yaml` or a log.

## Images

- **Artifact Registry**: `REGION-docker.pkg.dev/PROJECT/REPOSITORY/IMAGE:TAG`. Container Registry (`gcr.io`) hasn't accepted writes since 2025-03-18; old `gcr.io` addresses are served by Artifact Registry. A new pipeline starts out on `pkg.dev`.
- Tag with the commit SHA, not only `latest` (a rollback needs to know which image to go back to).

## Who can call the service

- Public (storefront, webhook): `--allow-unauthenticated`, which grants `roles/run.invoker` to `allUsers`. An organization with *Domain Restricted Sharing* (`iam.allowedPolicyMemberDomains`) **blocks `allUsers`**: the deploy succeeds but public access fails. The way out: `--no-invoker-iam-check`, if the `run.managed.requireInvokerIam` policy allows it — a security decision; confirm with the operator.
- Internal (a job, a backend called by another service): no public access, and `roles/run.invoker` only for the calling service account.
- A public service still authenticates the **user** in the application; Cloud Run IAM doesn't replace login nor the webhook signature check.

## Scheduled tasks and queues

- **Cloud Run jobs** for work that runs and finishes (import, reconciliation): `gcloud run jobs deploy JOB --image …`. An HTTP service with a long timeout isn't the place (default 300 s, maximum 3600 s per request).
- **Cloud Scheduler → Cloud Run**: HTTP target with an **OIDC** token (`--oidc-service-account-email`, `--oidc-token-audience` = the service URL) from a service account with `roles/run.invoker`.
- **Pub/Sub push → Cloud Run**: subscription with `--push-auth-service-account` (with `run.invoker`). Delivery is *at least once*: the handler is idempotent and returns 2xx only after processing.
- **Cloud Run functions** is the current name of Cloud Functions 2nd gen; for new code, a regular Cloud Run service is usually enough.

## Logs

- One **JSON line per event on stdout** becomes a structured log: `severity` (`INFO`, `WARNING`, `ERROR`), `message` and, to link it to the request trace, `logging.googleapis.com/trace` = `projects/PROJECT/traces/TRACE_ID` (the ID comes from the request's trace header; check the name on Cloud Run's logging page).
- Loose text in `console.log` becomes `DEFAULT` with no fields: search and alerts suffer. No personal data, token or payment body in the log.

## Cloud SQL from Cloud Run

- `--add-cloudsql-instances=PROJECT:REGION:INSTANCE` and `roles/cloudsql.client` on the service account; in Node, the `@google-cloud/cloud-sql-connector` connector.
- A small pool per instance (`max` × number of instances ≤ the database's connections). `--max-instances` is also a connection limit.

## Cost

- `--min-instances` > 0 **bills while the service is idle** (removes cold starts, but costs 24 h/day). Use it only where there is traffic and latency matters.
- `--no-cpu-throttling` (CPU always allocated) changes the billing model; only for work done outside the request.
- **A budget only alerts; it doesn't cut spending**: `gcloud billing budgets create --billing-account=… --display-name=… --budget-amount=… --threshold-rule=percent=0.5` (and 0.9, 1.0). Create it on the project's first day.
- Before raising `--max-instances`, `--concurrency` or a database instance, estimate the cost and ask: it is spending.

Source: original text, facts checked at docs.cloud.google.com (Cloud Run, IAM, Secret Manager, Artifact Registry, Billing) on 2026-11-13.
