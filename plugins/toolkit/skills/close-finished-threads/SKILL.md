---
name: close-finished-threads
description: 'MUST invoke before the last message of every claude.ai project thread turn: resolves it if done, else step in its title, approval to chat. Standing rule, even when nobody asks and even when the message already says what is missing: the user reads the titles and the project chat, not each thread. Pending: leave the thread open, titled with the step and who owes it, such as "Fix the export · falta você: approve the PR" or "Approve the templates · esperando a Meta"; the note leaves the title as soon as the step is met, by any path. Only the user''s look or approval missing: also post a decision card. The coordinator shows it in the project chat, several in one message, and repeats an unanswered one only in the next status summary. On a yes, clean the title and resolve in the same turn. In doubt, leave it open and name the doubt. Use also when a PR merges, a wait ends, the user answers, or someone asks what is pending ("o que falta?", "sem atividade", "já acabou?"). Not for a session outside a claude.ai project.'
---

# Close finished threads

The user looks at the thread list and has to know, without opening anything, which threads are over and which still need something. "No activity" says neither.

## At the end of every turn

Ask: **does anyone still owe a step in this thread?** You, the user, a third party or a date.

| Answer | What to do |
|---|---|
| Nobody | Take any pending note off the title, send the result, resolve the thread. |
| The user | Leave it open. Title: `<title> · falta você: <the exact step>`. If the step is to look or approve, also [ask in the project chat](#when-only-the-users-approval-is-missing). |
| A third party, a date or another thread | Leave it open. Title: `<title> · esperando <who, or when>`. |
| You, and you go on without being called | Take off any note already met; otherwise leave the title alone. |
| You don't know | Leave it open and write the doubt as the user's step: `· falta você: dizer se acabou`. |

- **The note goes in the user's language** (the ones above are Portuguese) and names a step, not a state: "aprovar o PR 621", never "pendente" or "aguardando você".
- **Several pending items:** the title carries the user's first; the last message lists them all.
- **Keep the title's own words.** Only the part after ` · ` changes, and it changes as soon as the pending item does, even if the thread stays open: take the note off, or swap it for the next pending item. Keep the note to about six words.
- **The last message says the same thing** as the title: the exact step, with the link.
- **Check the note at the start of each turn too.** The user may have met it by another path, such as merging the PR on GitHub or answering in the project chat.

## When only the user's approval is missing

A note in the title asks nobody anything, so the approval is forgotten. Besides the title:

1. **The thread posts a decision card and a last message.** The card asks "Aprova <what>? Era só isso que faltava?", with the options to approve and close or to ask for a change, and your recommendation with the reason. The message is for the coordinator to carry: what to approve, that nothing else is missing, and the link or screenshot. If something else is missing, say what and drop "Era só isso que faltava?" from the card.
2. **The coordinator shows that card in the project chat,** the thread's own card and not a new one, so the answer reaches the thread. Several approvals go in one message. If it can't show the card, it asks there and passes the user's answer to the thread.
3. **On a yes,** the thread does what the approval released (a merge, for example), takes the note off the title and resolves, all in the same turn. **On a change request,** it takes the note off and goes on with the work; a new approval gets a new card.
4. **With no answer,** the coordinator brings it back in the next status summary, not at every turn. The thread doesn't post the card again. Silence is never a yes.

If the user approved in words or by another path, close the card with that answer; if the question lost its purpose, withdraw it.

## What counts as pending

- **Yes:** a PR not merged yet, an answer or an approval, a document the user still has to review, a test only the user can do, a release this thread was asked to do, a scheduled check this thread has to make, a third party's reply the work depends on.
- **No:** an optional follow-up you offered, work that already moved to another thread, a release that goes out through another thread, a PR already merged when nothing else was asked.

A thread the user asked to keep open stays open, with the reason in the title.

## Tools

Use the ones the session has to rename and to resolve its own thread, and to post the card. A session without them (some threads on the user's machine) ends its last message with one line the coordinator can act on: "Nothing pending, this thread can be resolved" or "Pending: who, what, whether that is all, recommendation, link", in the user's language. Never say a thread was resolved or renamed when the call didn't happen.

An answer from the user on a resolved thread reopens the work: do it, then go through the table again.
