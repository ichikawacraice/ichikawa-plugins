---
description: Enables git's pre-push in this repository — each git push runs the security review once per sha; a high finding asks whether to go on; git push --no-verify skips it.
---

Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/standalone.mjs" --enable` at the root of this repository and show the output to the developer. If it says there is already a pre-push from somewhere else, don't touch it: explain that the developer has to merge the two by hand or use only the Claude Code hook. Also say that, after updating the plugin, running this command again updates the hook's copy.

This command only manages git's pre-push hook (`.git/hooks/pre-push` and its copy in `.git/security/`); it doesn't touch `.claude/settings.json`. A pre-push installed when the plugin was called `seguranca` counts as this plugin's: the script replaces it and deletes the old copy in `.git/seguranca/`.
