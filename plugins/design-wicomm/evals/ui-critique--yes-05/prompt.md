---
name: ui-critique--yes-05
description: triggers the subagent ui-critic
tags: [trigger, ui-critique, positive]
max_turns: 2
timeout_seconds: 180
allowed_tools: [Skill, Agent, Read, Glob, Grep]
append_system_prompt: "Context for this round: you are in the repository of a Wicomm React app (Next 15, Tailwind v4, front end in web/, design-wicomm plugin enabled, design/design-system.json at the root). The project files are not available here: decide what to do from the request, without looking for files."
---

I changed the home dashboard's look. Run it past the critic.
