# OWASP 2025 — reference

Adapted from agamm/claude-code-owasp (MIT, © agamm; license in `plugins/stack/licenses/LICENSE-agamm`) and from affaan-m/ECC (MIT).

## Top 10:2025

| # | Risk | Prevention in one line |
|---|---|---|
| A01 | Broken Access Control | Deny by default, check on the server, verify the resource's owner |
| A02 | Security Misconfiguration | Harden defaults, turn off what you don't use, no debug in production |
| A03 | Software Supply Chain Failures | Lockfile, verify integrity, audit dependencies |
| A04 | Cryptographic Failures | TLS 1.2+, AES-256-GCM, Argon2/bcrypt for passwords |
| A05 | Injection | Parameterized queries, validate input, safe APIs |
| A06 | Insecure Design | Threat modeling, rate limiting, controls from the design up |
| A07 | Authentication Failures | MFA, breached passwords blocked, secure sessions |
| A08 | Software or Data Integrity Failures | Sign packages, SRI on CDNs, safe deserialization |
| A09 | Logging and Alerting Failures | Log security events, structured format, alerting |
| A10 | Mishandling of Exceptional Conditions | Fail closed, don't leak internals, log with context |

## Before reporting a finding

A matching pattern is not a vulnerability. Confirm:

1. **Is the input attacker-controlled?** Trace it to its real origin (parameter, header, cookie, upload, webhook, queue message, third-party response). A constant, an enum and internal config are not injection sources.
2. **Is the sink reachable with that input?** Look at validation, allowlists, the ORM or middleware on the path (`middleware.ts`, decorators) before saying auth is missing: the check is often centralized.
3. **What is the blast radius?** Who triggers it, what do they gain, does it cross a trust boundary?

Severity by exploitability, not by pattern. State the concrete path ("this input reaches this point"). If it's theoretical or defense in depth, say so. If you can't tell from the available code, say that instead of asserting.

## ASVS 5.0 — the minimum (level 1)

The 5.0 IDs do **not** match the 4.0 ones; cite only the 5.0 IDs.

- Password of at least 8 characters (15+ recommended), no composition rules, allows pasting and password managers (6.2.1, 6.2.5, 6.2.7); block the 3000 most common (6.2.4)
- Anti-automation against credential stuffing (6.3.1); no default `root`/`admin` account (6.3.2)
- Session token from a CSPRNG, 128+ bits (7.2.3); new token on authentication (7.2.4); session unusable after logout/expiry (7.4.1)
- Function- and data-level access restricted to explicit permissions (8.2.1, 8.2.2), enforced in a trusted layer (8.3.1)
- Parameterized query/ORM (1.2.4), parameterized OS call (1.2.5), context-aware output encoding (1.2.1–1.2.3), no `eval` (1.3.2)
- Validation in a trusted layer, preferring allowlists (2.2.1, 2.2.2)
- TLS 1.2+ with a public certificate (12.1.1, 12.2.1, 12.2.2); no ECB nor PKCS#1 v1.5 (11.3.1, 11.3.2)
- No sensitive data in the URL/query (14.2.1)

Level 2 (the target for most): MFA (6.3.3), passwords checked against breached ones (6.2.12), no forced periodic change (6.2.10), and **all of security logging** (chapter 16: authentication attempts, authorization failures, unexpected errors, with when/where/who/what, protected against injection and tampering, shipped off the machine; a generic message to the user, details in the log).

## LLM Top 10 (2025) — if the app calls a model

| # | Risk | Mitigation |
|---|---|---|
| LLM01 | Prompt injection | Separate instructions from untrusted data, filter output, isolate privileges |
| LLM02 | Sensitive information disclosure | Sanitize RAG/context, limit what each user retrieves |
| LLM03 | Supply chain | Verify model/adapter provenance, pin versions |
| LLM04 | Data and model poisoning | Validate sources, detect anomalies at ingestion |
| LLM05 | Improper output handling | Model output is untrusted input: validate before SQL, shell, HTML, tool calls |
| LLM06 | Excessive agency | Few tools and permissions, human approval for destructive actions |
| LLM07 | System prompt leakage | Never put secrets or auth logic in the prompt |
| LLM08 | Vector and embedding weaknesses | Isolate vectors per tenant, access control at retrieval |
| LLM09 | Misinformation | Cite sources, require grounding for high-risk answers |
| LLM10 | Unbounded consumption | Per-user limits, caps on tokens and calls, timeouts |

Example of the safe pattern for LLM05: ask for structured output (a schema), validate it, and build the query with columns from a closed list; never run the SQL the model wrote.

Source: adapted from agamm/claude-code-owasp (MIT) and affaan-m/ECC (MIT).
