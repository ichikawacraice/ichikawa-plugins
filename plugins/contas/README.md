# contas

Local dashboard for people who use several accounts in the Claude desktop app on a Mac. The interface and commands are in Portuguese.

- **Each account's quota**: the 5 h and weekly windows side by side, with the time each one resets. A plan with no 5 h window (Ultra) shows only the week. A response in a format the dashboard doesn't know writes only the field names (`forma`) to `uso.json`, never the values. The bar goes from green (free) to red (near the limit).
- **List order**: the account in the app first; the others by weekly quota renewal, the one resetting soonest first. A week already reset, with no date or with no quota read goes last; ties, by name.
- **Account switching without Sign out** and without an e-mail code at every switch.
- **Code sessions carry over to the new account**: the conversation list comes along, and the ones that were responding when the app closed are resumed on their own.
- **Active sessions**: the Code conversations touched in the last 24 h, with the ones responding now highlighted.

Everything runs on `127.0.0.1`, with no npm dependencies (Node ≥ 20, native modules only).

## Install

```bash
claude plugin marketplace add ichikawacraice/ichikawa-plugins
claude plugin install contas@ichikawa-plugins
```

With the `barra` plugin enabled, the **Contas** (Accounts) button opens the dashboard. Without the plugin, from inside this folder: `node src/painel/cli.mjs` and `node src/troca/cli.mjs` (or `npm link` to have `painel-de-contas` and `trocar-conta` on the PATH).

## Use

```bash
painel-de-contas            # starts the dashboard at http://127.0.0.1:4791 and opens the browser
```

| On the dashboard | What it does |
|---|---|
| **Ler cota** (Read quota) | Asks macOS once for the Keychain password "Claude Safe Storage" (click **Allow**, not Always Allow) and reads the quota of every saved account. The password stays only in the dashboard's memory. |
| **Adicionar conta** (Add account) | Saves the open account, closes the app and opens it on the sign-in screen. Sign in with the other account (e-mail code, once per account); the app goes back to the previous account on its own. |
| **Trocar para esta** (Switch to this one) | Closes the app, puts in the chosen account's login, brings the conversation list and opens the app again (about 5 s). |
| **Dar nome** (Name it) | Gives the account a name in the list. |
| **Sincronizar lista** (Sync list) | Makes the open account's conversation list match the other accounts'. |

The same from the terminal: `trocar-conta --ajuda` (help).

### Coming from the old orchestration kit

If the kit already saved your accounts' logins, bring them over without signing in to each one again:

```bash
trocar-conta importar-do-kit
```

It copies the logins, names and last quota read from `~/.claude/orquestracao/troca-de-conta/`. The source stays as it was. After that the two installations go separate ways: use only one to switch accounts, otherwise the login saved in one ages while the other switches.

### As a Claude Code plugin (`contas`)

The repository is also the `contas` plugin: the bar's **Contas** button (`barra.json`) runs `node src/painel/abrir.mjs --sem-abrir`, which starts the dashboard detached if it isn't up, and the bar opens the page in the app's browser (`url` in `barra.json`). In the terminal, `abrir-painel-de-contas` does the same and opens the system browser. The `trocar-conta` skill lists the accounts and opens the dashboard, but never switches from inside the session: switching closes the app.

## What you need to know

- **Never use Sign out in the app to switch accounts.** It invalidates that account's saved login.
- **Switching closes the app.** Run the dashboard from a terminal, not from inside the app's Code tab.
- **Saved logins age.** If the app asks you to sign in again after switching, sign in with the e-mail code and use **Adicionar conta** with that account open.
- **The app may change its file formats** in an update. If `config.json` isn't in the expected format, the switch refuses without writing anything.
- **Terms of use:** having several accounts is not forbidden; using accounts to get around limits may break the plan's rules. That is why there is no automatic switching.

## What it writes and where

Data folder: `~/.claude-account-switcher/` (change it with `TROCA_DE_CONTA_DIR`). Folders `0700`, files `0600`.

| What | Where |
|---|---|
| Each account's login (3 keys from `config.json` + `Cookies`, encrypted as the app wrote them) | `contas/<account>/` |
| Account names (no token) | `estado.json` |
| Backup of `config.json` and `Cookies` before each switch (last 10) | `backups/<date>/` |
| Last quota read of each account and the e-mail (no token); on a `formato` error, the field names of the response (`forma`, no values) | `uso.json` |
| Outcome of the last action, read by the dashboard | `ultima-acao.json` |
| Conversations removed from the list because they were deleted in another account | `lista-reserva/` |

The conversation list stays where the app keeps it (`~/Library/Application Support/Claude/claude-code-sessions/`). The content of conversations (`~/.claude/projects`) is never touched.

## Development

```bash
npm test
```

## Credits

The switching logic is a Node port of [Claude Account Switcher](https://github.com/SnlperStripes/claude-account-switcher) by SnlperStripes (Apache-2.0); see [`NOTICE`](NOTICE).
