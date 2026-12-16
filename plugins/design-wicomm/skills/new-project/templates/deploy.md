# Deploy

> Template from `/design-wicomm:new`. Replace `<app>`, `<folder>` and `<team>`, and whatever the project has beyond the front; delete what doesn't apply.

## The production deploy is Vercel's

The `<app>` project on Vercel is connected to this repository, with the root at `<folder>`: every push to `main` builds and publishes production, and every PR gets a preview. The `install` downloads `@wicomm/tokens` and `@wicomm/guardas` from the public npm, without a token.

- `vercel.json` and the Vercel environment variables do **not** carry `NPM_RC`, `NPM_TOKEN` or `NODE_AUTH_TOKEN`: no package in the project needs a token.
- Finishing the merge publishes; check that it went live before calling the release done.

## How to check it went live

```bash
vercel list <app> --scope <team>
```

The latest deploy should show as `● Ready` / `Production`. `UNKNOWN` with a `?` duration is a deployment **blocked** before building (account or project), not a code error.

## Rollback

Promote the previous deploy in the Vercel dashboard (or `vercel promote <previous-deploy-url> --scope <team>`).
