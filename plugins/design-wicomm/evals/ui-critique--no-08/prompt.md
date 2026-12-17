---
name: ui-critique--no-08
description: does not trigger the subagent ui-critic
tags: [trigger, ui-critique, negative]
max_turns: 2
timeout_seconds: 180
allowed_tools: [Skill, Agent, Read, Glob, Grep]
append_system_prompt: "Context for this round: you are in the repository of a Wicomm React app (Next 15, Tailwind v4, front end in web/, design-wicomm plugin enabled, design/design-system.json at the root). The project files are not available here: decide what to do from the request, without looking for files."
---

Analyze the server log and tell me why it went down at 3am.
