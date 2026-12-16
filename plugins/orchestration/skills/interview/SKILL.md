---
name: interview
description: Interviews the operator patiently until the plan or the design has no blind spot — walks the decision tree, round by round, each question in the kit's format (concrete case, what happens if undecided, recommendation, number D#). Use when the operator says "interview me", "question me", "test this plan", "grill me", or when a big idea still has many loose decisions. Not needed for one-off questions in the middle of work; to design before planning, orchestration:brainstorming.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Interview

The interview method from `grilling`, by Matt Pocock ([mattpocock/skills](https://github.com/mattpocock/skills), MIT, license checked in the repository), adapted to the kit's question format.

## The method

**The decision tree.** Every decision opens others that depend on it. The **frontier** is the set of decisions whose prerequisites are already settled: what can be asked now without guessing what hasn't been answered yet.

1. Before asking, **look for what the code, the docs and the history already answer** (use `orchestration:explorer` if it's a lot of reading). A fact about the environment is your work; the operator only decides what is a decision. Don't block the round on it: ask the rest of the frontier and leave the one that depends on the fact for the next round.
2. **One round = the whole frontier**, numbered. Each question, complete:
   - `D1 · <title>`
   - **The case:** the concrete situation that raised the question, in plain words for an outsider, technical terms translated;
   - **If undecided:** what happens (nothing changes, it gets delayed, the default is assumed);
   - **Recommendation:** the answer you would pick and the reason. Word the question so that a "yes" accepts your recommendation.
3. **Wait for the answers.** Each answer pushes the frontier: recompute it, drop what became irrelevant, open what got unblocked. A question that depends on another one still open waits for the next round.
4. The `D#` numbers run through the whole conversation; a re-sent question keeps its number.
5. A low-risk question with a strong recommendation **doesn't become a question**: assume it, mark it *assumed, to confirm* and move on. Only ask what changes the work: the irreversible, the destructive, production, spending and whatever publishes outside.

## The end

The interview ends when the frontier is empty: every branch visited, nothing decided in silence. Then hand back the summary:
- **Decided** (D#, answer);
- **Assumed, to confirm** (with the reason);
- **Open**, depending on a fact still unknown.

**Don't act on the plan** before the operator confirms the understanding is shared. Confirmed, the design moves on to `orchestration:brainstorming` or `orchestration:plan`. If the operator is away, record the open questions in Inari (`questions new`) instead of waiting in the chat.
