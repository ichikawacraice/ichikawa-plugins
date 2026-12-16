---
description: Disables the security pre-push in this repository (only removes the hook that /security:enable-in-repo installed).
---

Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/standalone.mjs" --disable` at the root of this repository and show the output to the developer. A pre-push installed when the plugin was called `seguranca` also counts as this plugin's: the script removes it along with its copies in `.git/security/` and `.git/seguranca/`.
