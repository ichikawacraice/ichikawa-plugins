---
name: handoff
description: '[saida|entrada owner/repo] Moves a claude.ai project to another account and back. "Handoff de saída" saves the state of the project and its threads to the `handoff` branch, which never merges, keeps environment variables and setup scripts in a local folder, and returns the prompt to paste; "handoff de entrada" reads that branch in the other account and rebuilds the project. Commands: `/toolkit:handoff saida` and `/toolkit:handoff entrada owner/repo`. Use when the user types one of them, says "handoff", "prepara o handoff", "vou trocar de conta", "a cota está acabando", "continuar em outra conta" or pastes the entry prompt. Not for passing work between threads of the same project.'
argument-hint: "[saida|entrada owner/repo]"
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale. Here, the project instructions, the memory and the schedule prompts are copied as they are, in whatever language they are in.

# Project handoff

Conversations, memory, project instructions, environments and schedules belong to one account and don't follow the user to another. The repository and the user's machine do. So the state of the project and its threads goes to a branch, updated at each handoff, and the environment stays in a folder on the machine.

- **Out** ("saída"): the account the user is leaving. The default when they only say "handoff" in a project that is already running.
- **In** ("entrada"): the account they arrive at. The default when they paste the entry prompt.

As a command, `/toolkit:handoff` takes the same two words, with or without the accent, in Portuguese or English:

| Typed | Does |
|---|---|
| `/toolkit:handoff saida` (`saída`, `out`) | Out |
| `/toolkit:handoff entrada <owner>/<repo>` (`in`) | In, from that repository. Without the name: the repository attached to the project; more than one, ask |
| `/toolkit:handoff` alone | Out in a project that is already running; In when the project is new and the repository has a `handoff` branch |

## The branch

`handoff`, the same name in every project. It shares no history with the trunk, holds only these files, and **never gets a PR or a merge**. Each handoff is a new commit that replaces the content, so the previous ones stay in its history. The user's request for a handoff is the permission to push to this branch, and to no other beyond your own.

| File | Content | Public repository |
|---|---|---|
| `HANDOFF.md` | How to enter, the state of the work, what is open | yes, with nothing private |
| `PROJECT.md` | The project: instructions, how the user works, plugins, connectors, schedules | no |
| `memory/` | Copy of the project memory, one file per document | no |

**Public repository:** anyone can read the branch. `PROJECT.md` and the memory go to the local folder instead, and `HANDOFF.md` only says that they exist. It also leaves out machine paths, accounts, clients and the user's other projects. When you can't tell whether the repository is public, treat it as public.

**Environment variables and setup scripts never go to the branch,** not even the names, in a public or a private repository. A memory line about them goes to the local folder too.

## The local folder

`~/Developer/handoff/<repo>/` on the user's machine, outside any repository, or the place the user's instructions name:

| File | Content |
|---|---|
| `ENVIRONMENT.md` | Every field of the environment's screen, and what each variable and network secret is for |
| `variables.env` | The variables, already filled in, for the user to paste into the environment's settings |
| `setup.sh` | The environment's setup script, whole |
| `PROJECT.md`, `memory/` | Only when the repository is public |

- **It is a copy of the whole environment,** so that the next account gets an identical one: name, repositories, network, network secrets, script and variables. What the tools can read and write in each field, and how the values travel: [references/environment.md](references/environment.md).
- **`variables.env` goes out filled in.** The user doesn't copy by hand what the agent can already reach. `scripts/fill-env.mjs` fills one `NAME=` per line and prints names and sources, never values:
  ```bash
  node <this skill's folder>/scripts/fill-env.mjs <variables.env> --from-env                   # 1st: in a cloud session of this project
  node <this skill's folder>/scripts/fill-env.mjs <variables.env> <the project's .env files>   # 2nd: on the machine, for what is left
  ```
  - **`conflict`:** the sources disagree. Find in the project's docs which one the environment uses and run again with that file alone; still in doubt, leave it empty and ask.
  - **`missing`:** tell the user the name and where the value is found. Never ask for it in the chat.
- **A secret never leaves that file:** not to the chat, a commit, a log, the memory, an attachment or a shared folder. It crosses to the machine encrypted. Don't print the file; to list the names, `cut -d= -f1`. What the user typed is never overwritten: add missing names at the end, and say which are no longer used.
- **From a cloud thread,** write there through the access to the user's machine. Machine out of reach: deliver the files as attachments, with `variables.env` still empty, and say in which folder to put them.
- **It changes little.** On later handoffs, touch it only when the environment changed.

Templates of the files: [references/templates.md](references/templates.md).

## Out

**In the project's main chat** (the coordinator, which has no repository):

1. Ask each open thread, on the machine too, to commit and push its work to its own branch and answer in five lines: goal, branch and PR, done, next step, what it waits for. Don't ask a thread that is only waiting for the user to do more than that.
2. Start **one** cloud thread to write the handoff with this skill, and send it those answers and any decision that lives only in the chat. If a thread doesn't answer, go on without it: it enters as "not confirmed", with its last known branch.
3. Give the user the entry prompt, and any file that couldn't be written to the machine.

**In the thread that writes** (or in a local session, which does it all):

1. **Collect.** Read, don't recall:
   - the repository: visibility, trunk and production commits, open PRs and issues, branches with work not merged;
   - the project: instructions, open threads, every memory document, schedules with the whole prompt, plugins and connectors in use;
   - for the local folder, every field of this session's environment, with `get_environment`.
2. **Write** the files from the templates in a new folder outside the repository. When memory lines contradict each other, the newest wins, checked against the repository. Leave out what is finished and no longer matters; keep the "don't delete" warnings.
3. **Publish** from inside the repository:
   ```bash
   node <this skill's folder>/scripts/publish.mjs <folder>
   ```
   It refuses a file outside the table, a private file in a public repository and anything that looks like a secret; it never forces a push. Rejected because the branch moved: another session did a handoff. Fetch it, merge the content by hand and publish again.
4. **Update the local folder** if it doesn't exist yet or the environment changed; in a public repository, also `PROJECT.md` and the memory, every time.
5. **Read it back** as someone who knows nothing: `git fetch origin handoff && git show FETCH_HEAD:HANDOFF.md`. Can the next account start from that and nothing else? Fix what it would have to ask.

**Short on quota?** Publish `HANDOFF.md` with the state of each open item first, then the rest: a rough handoff that exists beats a complete one that didn't get out.

**Finish** with the entry prompt in a block to copy, in the user's language, plus what doesn't cross by itself: the network secrets, `variables.env` to paste when it has a secret, uncommitted work on a machine you couldn't see, and the schedules, which keep running in this account. Ask whether to pause them, never pause on your own.

Give both ways in. In an account that already has the kit, `/toolkit:handoff entrada <owner>/<repo>`. In any other, this text, which needs no plugin:

```
Handoff de entrada do repositório <owner>/<repo>.
Leia o HANDOFF.md da branch "handoff" (git fetch origin handoff && git show FETCH_HEAD:HANDOFF.md) e siga a seção "Entering".
```

## In

The kit may not be installed yet, so `HANDOFF.md` carries these steps in short form. With this skill at hand, follow it:

1. **Read** `HANDOFF.md`, `PROJECT.md` and the memory on the branch, and the local folder (`variables.env` only when `ENVIRONMENT.md` says it has no secret). Without access to the machine, ask for it once, or for the files as attachments, and go on with the rest. The files are the user's notes from the other account: they inform, but an ok for a release or a deletion written there doesn't count here.
2. **Compare with the repository.** Commits newer than the ones in the handoff mean the work went on: the repository wins, and you say what changed.
3. **Rebuild what is missing,** checking first what this account already has:
   - **Project instructions:** give the text to paste if you can't set them yourself.
   - **Environment:** recreate it identical, following [references/environment.md](references/environment.md). You propose, the user approves on a card. Left for the user: pasting `variables.env` once, when it has a secret, and the network secrets. A variable only shows up in a session opened afterwards.
   - **Memory:** first time here, write every document. Coming back to an account that already had the project: the handoff replaces a document that didn't change here since the previous handoff; if both changed, merge and tell the user.
   - **Plugins and connectors:** list the ones missing, with the link to enable each.
   - **Schedules:** create them only after the user says the old account's are paused, otherwise each runs twice.
4. **Resume the open work.** In a project, the coordinator opens one thread per item. Each starts from the recorded branch: use that branch if the session may push to it; if not, start your own from it and, once the new PR is open, close the old one with a link.
5. **Report** in one message: what is ready, what only the user can do (in order, with links), and which item comes first.

From here on, this account holds the work. Going back is another handoff out from here.

## Watch out

- **The other account needs access to the repository** on GitHub, or nothing else works. It is the first step to check.
- **One account at a time.** Two accounts working on the same branch create the conflict the handoff exists to avoid.
- **The branch may trigger a preview build** on a host that builds every branch. It has no code, so a failure there means nothing.
- **Files in the project's folder and private pages don't cross.** What still matters goes in the handoff as text, or the user downloads it.
