---
name: close-finished-threads
description: 'MUST invoke before the last message of every claude.ai project thread turn: resolves it if done, else puts "· falta você: step" in its title. Standing rule, even when nobody asks and even when the message already says what is missing: the user reads only the titles in the thread list. Resolve in the same turn the work ends. While something is pending, leave the thread open and rename it with the step and who owes it, such as "Fix the export · falta você: approve the PR" or "Approve the templates · esperando a Meta". In doubt, leave it open and name the doubt. Use also when a PR merges, when a wait ends, or when someone asks what is still pending ("o que falta?", "sem atividade", "já acabou?"). Not for a session outside a claude.ai project.'
---

# Close finished threads

The user looks at the thread list and has to know, without opening anything, which threads are over and which still need something. "No activity" says neither.

## At the end of every turn

Ask: **does anyone still owe a step in this thread?** You, the user, a third party or a date.

| Answer | What to do |
|---|---|
| Nobody | Take any pending note off the title, send the result, resolve the thread. |
| The user | Leave it open. Title: `<title> · falta você: <the exact step>`. |
| A third party, a date or another thread | Leave it open. Title: `<title> · esperando <who, or when>`. |
| You, and you go on without being called | Leave the title alone; the work is in progress. |
| You don't know | Leave it open and write the doubt as the user's step: `· falta você: dizer se acabou`. |

- **The note goes in the user's language** (the ones above are Portuguese) and names a step, not a state: "aprovar o PR 621", never "pendente" or "aguardando você".
- **Several pending items:** the title carries the user's first; the last message lists them all.
- **Keep the title's own words.** Only the part after ` · ` changes, and it changes as soon as the pending item does. Keep the note to about six words.
- **The last message says the same thing** as the title: the exact step, with the link.

## What counts as pending

- **Yes:** a PR not merged yet, an answer or an approval, a document the user still has to review, a test only the user can do, a release this thread was asked to do, a scheduled check this thread has to make, a third party's reply the work depends on.
- **No:** an optional follow-up you offered, work that already moved to another thread, a release that goes out through another thread, a PR already merged when nothing else was asked.

A thread the user asked to keep open stays open, with the reason in the title.

## Tools

Use the ones the session has to rename and to resolve its own thread. A session without them (some threads on the user's machine) ends its last message with one line the coordinator can act on: "Nothing pending, this thread can be resolved" or "Pending: who, what", in the user's language. Never say a thread was resolved or renamed when the call didn't happen.

An answer from the user on a resolved thread reopens the work: do it, then go through the table again.
