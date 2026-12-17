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

If superpowers is installed from another marketplace (e.g. `superpowers-marketplace`), uninstall it: the toolkit brings `superpowers@claude-plugins-official`.

Turn auto-update on so the packs follow upstream: `/plugin` > Marketplaces > `ichikawa-plugins` > Enable auto-update (same for `claude-plugins-official`).

If `claude plugin list` shows toolkit as failed to load on a first install, install the missing official dependency it names (for example `claude plugin install skill-creator@claude-plugins-official`).

## Codex

Codex has no dependencies and no skill subsets, so a script does it: it adds this repo's Codex marketplace (`.agents/plugins/marketplace.json`), installs toolkit, superpowers, modern-web-guidance, impeccable, ponytail and the Trail of Bits plugins, and links the subset skills (mattpocock-skills, vercel-skills, shadcn, tailwind-design-system, read from `.claude-plugin/marketplace.json`) into `~/.agents/skills` from shallow clones in `~/.agents/vendor`. Needs `git` and `codex`. From a clone of this repo:

```bash
node plugins/toolkit/bin/codex.mjs install
git pull && node plugins/toolkit/bin/codex.mjs update   # upgrades the marketplace, re-adds the plugins, pulls the clones, fixes the links
```

`--source <path>` points the marketplace at a local checkout instead of GitHub. The script only removes links in `~/.agents/skills` that point into `~/.agents/vendor` and left the subset; anything else there is left alone (a skill name already taken by a folder is reported as `skip`).

`bin/codex.mjs` is macOS/Linux only. Windows is not supported yet (`codex` resolves to `codex.cmd` and symlinks need developer mode).
