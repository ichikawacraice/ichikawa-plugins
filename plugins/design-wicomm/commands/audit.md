---
description: '[project root] [front folder] Audits an existing React app against the base, read only, and records the drift numbers, the anatomy, the component map and the per-screen scores.'
argument-hint: "[project root] [front folder]"
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

Follow the `audit-project` skill of the `design-wicomm` plugin. Project and front folder: `$ARGUMENTS` (empty = this repository; find the front folder from `package.json`). Read only in the audited project: no installing, building or writing in it.
