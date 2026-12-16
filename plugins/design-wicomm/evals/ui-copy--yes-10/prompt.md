---
name: ui-copy--yes-10
description: triggers the skill ui-copy
tags: [trigger, ui-copy, positive]
max_turns: 2
timeout_seconds: 180
allowed_tools: [Skill, Read, Glob, Grep]
append_system_prompt: "Context for this round: you are in the repository of a Wicomm React app (Next 15, Tailwind v4, front end in web/, design-wicomm plugin enabled, design/design-system.json at the root). The project files are not available here: decide what to do from the request, without looking for files."
---

The settings screen texts use technical database terms. Rewrite them in the words of the people who use it.
