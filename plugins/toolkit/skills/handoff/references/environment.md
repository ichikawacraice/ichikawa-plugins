# The cloud environment

The target is the "Edit cloud environment" screen (project settings, environment, gear). The next account gets the same screen, field by field.

| Field | Out: how it is read | In: how it is recreated |
|---|---|---|
| Name | `get_environment` | `create_environment` |
| Repositories | `get_environment` | `create_environment`, for the ones attached to the session |
| Network access | `get_environment` | Limited with exact hosts: `create_environment`. Full: create first; then a session **inside** the new environment proposes `update_environment` with `network_access: unrestricted`. A wildcard host: the user, on the screen |
| Setup script | `get_environment` (whole only when the user can edit the environment) | `create_environment`, up to 100 lines of 200 bytes; longer, the user pastes `setup.sh` |
| Environment variables | names from `get_environment`, values with `fill-env.mjs --from-env` in a session of that environment | none is secret: `create_environment`. **Any is secret: the user pastes the whole `variables.env` once**, and it covers them all |
| Network secrets | name, host and header from `get_environment` | the user, on the screen. The value can't be read again after it is saved, not even by the user: it comes from the service that issued it, or from where the user keeps it. In the macOS Keychain: write the service name in `ENVIRONMENT.md` and give the user `security find-generic-password -s <service> -w \| tr -d '\n' \| pbcopy`, which copies it without showing it |

`get_environment` with an id describes another environment, but the values of the variables exist only inside a session of that environment.

A key, token or password never goes through `create_environment` or `update_environment`: the call and the approval card show the values. That is the reason for the single paste. With a session on the user's machine, `pbcopy < variables.env` (macOS) leaves it ready to paste, without showing it.

## Out: values from the cloud to the machine

1. In a folder of the container's own disk, not the project's shared folder, write `variables.env` with one `NAME=` per line and run `fill-env.mjs variables.env --from-env`.
2. Send it encrypted, so that no value shows up in a command, in the chat or in a shared file. Only the machine has the key:
   ```bash
   # on the machine (device_bash), in its scratch folder: prints a public certificate
   openssl req -x509 -newkey rsa:2048 -nodes -keyout handoff.key -out handoff.crt -subj /CN=handoff -days 1 2>/dev/null; cat handoff.crt
   # in the cloud session, with that certificate saved as handoff.crt: prints only encrypted text
   openssl cms -encrypt -aes256 -binary -outform DER -in variables.env handoff.crt | base64 -w0
   # on the machine again, with that text in place of <text>
   umask 077; echo '<text>' | base64 -d | openssl cms -decrypt -binary -inform DER -inkey handoff.key -out <local folder>/variables.env; rm -f handoff.key handoff.crt; cut -d= -f1 <local folder>/variables.env
   ```
   If the machine already has a `variables.env`, decrypt to another name in the scratch folder and use that as a source of `fill-env.mjs`, so that what the user typed stays.
3. Delete the copy in the container.

Some names come back `missing` even when they are set: commands can't read `ANTHROPIC_API_KEY`, other model provider keys and `OTEL_*`. Say so and where to get each.

## Out: values from the machine

Only for what the cloud didn't have: `fill-env.mjs <variables.env> <the project's .env files>`. They may differ from the cloud (`localhost`, for example): use the ones for the same environment, and tell the user which names came from there. A production file only when `ENVIRONMENT.md` says that environment uses production. When the user's settings forbid reading `.env`, don't go around it: the script counts as reading.

## In: recreating it

1. Read `ENVIRONMENT.md` and `setup.sh`. If its table says that no variable is secret, read `variables.env` too; otherwise leave it closed.
2. An environment with that name may already exist: compare it and propose only the difference.
3. Propose the environment with everything the table above allows. The user approves on the card.
4. Ask the user, in one message, only for what is left: select the environment in the project's settings, paste `variables.env` into Environment variables, add each network secret, save.
5. In a **new** session, check with `get_environment` that name, network, script and names match `ENVIRONMENT.md`. If the network should be Full, propose it here. Report any difference.
