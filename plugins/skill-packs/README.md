# skill-packs

The one plugin to install: it ships no skill and depends on the kit and on every skill pack it uses.

| Dependency | From |
|---|---|
| `toolkit`, `security` | this repository |
| `mattpocock-skills` (`codebase-design`, `diagnosing-bugs`, `domain-modeling`, `improve-codebase-architecture`, `prototype`, `research`, `tdd`, `grill-me`, `grilling`, `handoff`), `vercel-skills`, `shadcn`, `tailwind-design-system` | subsets this marketplace cuts from the upstream repositories, nothing copied |
| `impeccable` | its own marketplace, `impeccable` |
| `supabase` | `claude-plugins-official` |

It exists apart from `toolkit` because Claude Code refuses to load a plugin when a project turns off one of its dependencies. A project that turns off a pack sees `skill-packs` as failed to load, which costs nothing, while `toolkit` and the other packs keep working.

Install: the [root README](../../README.md#install-and-update). Licenses: [`docs/third-party.md`](../../docs/third-party.md).
