# toolkit

One install for our process skills and the skill packs they rely on.

- Ours (`skills/`): `lean-tests`, `ui-tests`, `safe-migrations`, `click-audit`, `performance`, `technical-seo`, `delivery-flow`, `google-cloud`.
- Dependencies (installed from their upstream repos, nothing copied here): superpowers, supabase, skill-creator, claude-md-management (official marketplace); mattpocock-skills, vercel-skills, shadcn, tailwind-design-system, modern-web-guidance, impeccable, ponytail; Trail of Bits `differential-review`, `fp-check`, `sharp-edges`, `static-analysis`, `supply-chain-risk-auditor`, `insecure-defaults`. Licenses: `docs/third-party.md`.

## Install

```bash
claude plugin marketplace add anthropics/claude-plugins-official   # the official packs live here
claude plugin marketplace add ichikawacraice/ichikawa-plugins
claude plugin install toolkit@ichikawa-plugins
```

Turn auto-update on so the packs follow upstream: `/plugin` > Marketplaces > `ichikawa-plugins` > Enable auto-update (same for `claude-plugins-official`).

If `claude plugin list` shows toolkit as failed to load on a first install, install the missing official dependency it names (for example `claude plugin install skill-creator@claude-plugins-official`).
