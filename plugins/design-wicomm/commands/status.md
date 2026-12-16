---
description: Shows the Wicomm system version in the project, the drift of the base and of the installed components, and the average of the latest critiques.
allowed-tools: Bash(node:*)
---

Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/status.mjs" "$(git rev-parse --show-toplevel)"` and show the output as is. Then, in at most three lines, the next step it calls for (project outdated → `/design-wicomm:update`; component edited in project → the edit goes back to the registry, skill `kit-component`; score below the threshold → the screens pulling the average down; no `design/design-system.json` → `/design-wicomm:new` or `/design-wicomm:audit`).
