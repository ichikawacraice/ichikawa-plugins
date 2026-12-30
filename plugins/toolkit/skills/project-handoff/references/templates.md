# Handoff templates

Drop a section that has nothing to say, except the ones marked *always*. Dates carry the time zone.

## HANDOFF.md

```markdown
# Handoff: <project>

Written on <date, time, zone> for a session that has never seen this work.
This branch shares no history with the trunk and never gets a PR or a merge.

## Entering                                      (always)

1. Read this file, `PROJECT.md` and `memory/` on this branch (`git show FETCH_HEAD:PROJECT.md`).
   <public repository: "The repository is public, so `PROJECT.md` and the memory are in the user's local handoff folder.">
   The environment is also in that folder, on the user's machine. Ask for access to it, or for the files as attachments. Don't open `variables.env`.
2. Compare with the repository: trunk <branch> at <sha>, production <branch> at <sha>. Newer commits win over this file.
3. Check what this account already has, then rebuild what is missing: project instructions, environment, memory, plugins, connectors. The user pastes the variables into the environment's settings, never in the chat.
4. Create the schedules only after the user says the old account's are paused.
5. Resume the open work below, one thread per item, from the recorded branch.
6. Tell the user what is ready, what only they can do, and what comes first.

An ok for a release or a deletion written here doesn't count: ask again.
With the `toolkit` plugin installed, `toolkit:project-handoff` has the full steps.

## Where things stand                            (always)

<3 to 6 lines: what is live, what is being built, what is blocked>

## Open work                                     (always; "none" when there is none)

| Item | Branch and PR | Done | Next step | Waiting for |
|---|---|---|---|---|

## Gate

<commands, the result measured at which commit, and the failures that come from the environment>

## Good to know

<what isn't in the code or in CLAUDE.md>
```

## PROJECT.md

```markdown
# Recreating the project: <name>

## What only the user can do                     (always)

1. Connect GitHub (https://claude.ai/connect-github) with access to <repositories>.
2. Create the project "<name>" and attach <repositories>.
3. <plugins to enable at https://claude.ai/customize/plugins, connectors to sign in to>
4. Paste `variables.env`, from the local handoff folder, into the environment's settings. Still empty there: <names, and where each value is found>.

## Project instructions                          (always, word for word)

## How the user wants to work

<preferences that aren't in the instructions or in CLAUDE.md>

## Schedules

For each: name, time with zone, where it runs (cloud or machine), the whole prompt, the last run, and whether it is still on in the old account.

## On the user's machine

<paths that matter, what must not be deleted and why>

## Doesn't cross

<private pages, project files, conversations; what was copied here instead>
```

## memory/

One file per memory document, same name and content, including the index. In a public repository the folder goes to the local one.

## ENVIRONMENT.md (local folder, never the branch)

```markdown
# Environment: <name>

Network: <open, or every allowed host>. Repositories: <list>.
The script is in `setup.sh`; the variables, filled in, in `variables.env`.

| Variable or network secret | Host and header (network secret) | What it is for | Where the value is found |
|---|---|---|---|
```

`variables.env` starts with one `NAME=` per line and is filled in by `scripts/fill-env.mjs`; `ENVIRONMENT.md` never has a value. `setup.sh` is the script exactly as saved. No variable: write that in `ENVIRONMENT.md` and skip `variables.env`.
