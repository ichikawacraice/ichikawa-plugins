# Report format

The same for `/security:review` and `/security:scan`, in the chat and in the file. Sections with no content show "none" (they don't disappear), except "Dismissed" and "Finding details", which disappear when empty.

The report is written in English. The verdict phrases below are fixed literal English whatever the user's language: the pre-push and the Claude Code hook (`scripts/standalone.mjs`) look for "fix before merge" to decide whether there is a high finding.

## Severity

| Mark | Level | When |
|---|---|---|
| 🔴 | Critical | exploitable today, without login, with a real gain (money, a benefit, another customer's data, an account) |
| 🟠 | High | exploitable with an ordinary login, or a secret exposed in the code or in the history |
| 🟡 | Medium | needs one more condition (another bug, a configuration, internal access) |
| ⚪ | Low | hardening: not exploitable on its own, but removes a barrier |

Confidence (0–10) is a separate column: severity is not certainty.

## Verdict

- **Review:** "fix before merge" when there is a 🔴 or 🟠 confirmed by the verifier (medium and deep), or with confidence ≥ 8 at light, or a secret in the diff. Otherwise, "good to go".
- **Scan:** "fix before the next deploy" under the same conditions (a secret anywhere, including only in the history). Otherwise, "no urgency".

## Template

```markdown
# Security · <repository: name of the origin remote, else the folder> · <review|scan> <level> · <YYYY-MM-DD>

**Target:** <diff of <sha> against <base> | whole repository at <sha> | since <sha> (<n> commits)> · <n> files
**Verdict:** <fix before merge | fix before the next deploy | good to go | no urgency>
🔴 <n> critical · 🟠 <n> high · 🟡 <n> medium · ⚪ <n> low · <n> dismissed

## Findings

From most to least severe, numbered in that order: F1 is the most severe.

| # | Severity | Where | What | Rule | Confidence |
|---|---|---|---|---|---|
| F1 | 🔴 Critical | `file:line` | <one line> | CASA-1 | 9 |

## Attack surface
<!-- scan only; in a review, only the entries the diff touches -->

| Route | Methods | Public? | Checks session? | Personal data? | Findings |
|---|---|---|---|---|---|
| `/_v/api/...` | POST | yes | **no** | CPF, email | F1 |

"Checks session?" comes from the model-free map and is checked by the AI; say "not checked" when the AI didn't read the route.

## Secrets

| Type | Where | History only? | Still works? |
|---|---|---|---|
| generic-api-key | `file:line` (commit `abc1234`) | no | not verified |

Never the value. With a secret: "Rotate the credential in the source system; removing it from the code isn't enough."

## Dependencies
<!-- scan only -->

| Package | Version | Vulnerability | Severity | Fixed in |
|---|---|---|---|---|

## Finding details

### F1 · 🔴 <title>
- **Where:** `file:line` (and the other spots with the same cause)
- **Rule:** CASA-n or category
- **How someone exploits it:** who calls what, with which data, and what they gain
- **How to fix:** the concrete step, citing the pattern the repository itself already uses
- **Variants:** <deep only: other places with the same cause>

## Dismissed on the second read

| # | What it looked like | Why it isn't |
|---|---|---|

## Coverage

- **Looked at:** <files and areas the AI read; number of batches and agents>
- **Without a model:** gitleaks <ran|skipped>, TruffleHog <…>, house rules <…>, osv-scanner <…>
- **Out of scope:** a partner's backend that isn't in the repository; platform configuration (admin, edge CORS, firewall); <unrecognized stack, if that's the case>
- **Time:** <min:s>
- **Next** (scan only): `/security:scan <level> --since last` starts from `<sha>`
