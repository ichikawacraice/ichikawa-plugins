# House rules

What the reviewer enforces beyond the general categories. Every violated rule is a finding, with the rule's code. The `CASA-n` codes are stable: reports and projects cite them. The rule IDs in `rules/house.yaml` (`casa-…`) and `rules/gitleaks.toml` (`credencial-em-constante`) are kept from the original version, so existing `nosemgrep:` comments and `.gitleaksignore` lines keep working.

- **CASA-1 · A route that matters requires a session.** A `public: true` route in `service.json` (VTEX IO), an API route or an endpoint that calls a third party, moves money or a benefit, or reads or writes customer data requires a session checked on the server: a validated `VtexIdclientAutCookie` (`getShopperIdentity`, `vtexId`, `getAuthenticatedUser`) or the platform's equivalent. Look in the repository for the login pattern it already uses and cite it in the fix.
- **CASA-2 · Identity and price come from the server.** Personal data (CPF, email, phone), plan, price, discount and account identifier come from the profile or the session on the server, never from the request's body, query or headers.
- **CASA-3 · Ownership and eligibility on the server.** Who is allowed (active subscriber, paid order, owner of the account or the resource) is checked on the server, not in the front end.
- **CASA-4 · A credential never in the code.** Not as a default, not a staging one. It comes from settings or a secret, and a missing credential returns 500.
- **CASA-5 · A third party's error doesn't go raw to the browser.** No passing on `error.response.data`, a stack or the partner's message.
- **CASA-6 · Front end without keys or internal URLs.** In React, Scriban or Liquid, no internal or admin API URL and no `appKey`/`appToken`.
