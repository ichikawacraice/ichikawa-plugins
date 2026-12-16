---
name: ui-architecture-review--yes-02
description: triggers the subagent designer
tags: [trigger, ui-architecture-review, positive]
max_turns: 2
timeout_seconds: 180
allowed_tools: [Skill, Agent, Read, Glob, Grep]
append_system_prompt: "Context for this round: you are in the repository of a Wicomm React app (Next 15, Tailwind v4, front end in web/, design-wicomm plugin enabled, design/design-system.json at the root). The project files are not available here: decide what to do from the request, without looking for files."
---

The customer detail screen is confusing, it has too much information. Redesign it.
