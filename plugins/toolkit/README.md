# toolkit

Our process skills and two agents. No hooks and no `bin/`, so it behaves the same on the machine and in a claude.ai thread. The skill packs come with [`skill-packs`](../skill-packs/README.md), the one plugin to install.

- Skills (`skills/`): `delivery-flow`, `lean-tests`, `ui-tests`, `safe-migrations`, `click-audit`, `performance`, `technical-seo`, `google-cloud`, `codex-images` (needs the user's machine, where Codex is signed in), `triage-issue`, `close-finished-threads`, `handoff` (`/toolkit:handoff saida` and `/toolkit:handoff entrada`: moves a claude.ai project to another account through the `handoff` branch; `mattpocock-skills:handoff` is another thing, a summary for the next session).
- Agents (`agents/`): `reviewer` (read only, for a risky change, separate from whoever wrote it) and `executor` (one well-defined task from a plan).

`close-finished-threads` is a standing rule, not a task: a plugin without hooks can only reach every session through the skill list, so the whole rule is in its `description` (and its gist in the name, which stays listed even when Claude Code drops descriptions to save context). Keep it there when editing, with its three parts (resolve, say in the title, take the approval to the chat) in the first 145 characters: the Claude app can cut the rest.

Install, update and the cloud setup: the [root README](../../README.md#install-and-update).

Why two plugins: Claude Code refuses to load a plugin when a project turns off one of its dependencies. `toolkit` has none, so a project can turn off any pack and our skills keep working; only `skill-packs`, which ships no skill, shows as failed to load there.

## Codex

Codex has no dependencies and no skill subsets, so a script does it: it adds this repo's Codex marketplace (`.agents/plugins/marketplace.json`), installs toolkit and impeccable, and links the subset skills (mattpocock-skills, vercel-skills, shadcn, tailwind-design-system, read from `.claude-plugin/marketplace.json`) into `~/.agents/skills` from shallow clones in `~/.agents/vendor`. Needs `git` and `codex`. From a clone of this repo:

```bash
node plugins/toolkit/scripts/codex.mjs install
git pull && node plugins/toolkit/scripts/codex.mjs update   # upgrades the marketplace, re-adds the plugins, pulls the clones, fixes the links
```

`--source <path>` points the marketplace at a local checkout instead of GitHub. The script only removes links in `~/.agents/skills` that point into `~/.agents/vendor` and left the subset; anything else there is left alone (a skill name already taken by a folder is reported as `skip`). It doesn't uninstall Codex plugins that left the kit (superpowers, modern-web-guidance, Trail of Bits): `codex plugin remove <name>@ichikawa-plugins`.

The script is macOS/Linux only (`codex` resolves to `codex.cmd` on Windows and symlinks need developer mode).
