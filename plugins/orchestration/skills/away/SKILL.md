---
name: away
description: Turns the operator's away mode on or off (`/away on`, `/away off`) and shows the status with no argument. Only the operator turns it on and off, through the command; no session calls it on its own.
argument-hint: on | off
disable-model-invocation: true
---

# Away mode

Argument received: `$ARGUMENTS`

## No argument

`questions away`: prints the status. Say in one line whether it's on and since when.

## `on`

1. `questions away on`.
2. If this session is the orchestrator: this turn is the operator's, the last chance to open a session without the window. Open now the owners of the items without an owner, through the "New request" section (`questions item list`, "queued · no owner"). Answer in one line: how many you opened and what stayed in the queue.
3. Another session: confirm it's on, in one line.

## `off`

1. `questions away off`.
2. If this session is the orchestrator: follow the "On return" section of the `orchestration:orchestrator` skill right away, in this turn.
3. Another session: say the orchestrator delivers the summary in its next message.

## Any other argument

Run nothing. Say the values are `on` and `off`.
