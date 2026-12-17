---
name: update-system--no-10
description: does not trigger the skill update-system
tags: [trigger, update-system, negative]
max_turns: 2
timeout_seconds: 180
allowed_tools: [Skill, Read, Glob, Grep]
append_system_prompt: "Context for this round: you are in the repository of a Wicomm React app (Next 15, Tailwind v4, front end in web/, design-wicomm plugin enabled, design/design-system.json at the root). The project files are not available here: decide what to do from the request, without looking for files."
---

Write a migration that adds the status column to the orders table.
