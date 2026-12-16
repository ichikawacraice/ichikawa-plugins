---
name: standardization-plan--yes-07
description: triggers the skill standardization-plan
tags: [trigger, standardization-plan, positive]
max_turns: 2
timeout_seconds: 180
allowed_tools: [Skill, Read, Glob, Grep]
append_system_prompt: "Context for this round: you are in the repository of a Wicomm React app (Next 15, Tailwind v4, front end in web/, design-wicomm plugin enabled, design/design-system.json at the root). The project files are not available here: decide what to do from the request, without looking for files."
---

Make the standardization plan: Tailwind v4 first, then tokens with a bridge, primitives, shell and screens.
