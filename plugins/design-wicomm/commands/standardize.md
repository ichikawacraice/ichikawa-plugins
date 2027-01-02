---
description: '[audit path] Builds, from the audit, the plan to standardize on the base in slices (entry into the system, Tailwind v4, tokens with a bridge, primitives, shell, screens, removing the bridge).'
argument-hint: "[audit path]"
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

Follow the `standardization-plan` skill of the `design-wicomm` plugin. Audit: `$ARGUMENTS` (the path of the audit file, in any folder; empty = the most recent in `docs/design/audit-*.md`, or the older `docs/design/auditoria-*.md`; with none, run `/design-wicomm:audit` first). Write only the plan; don't execute any slice.
