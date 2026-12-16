---
name: new-project--yes-01
description: triggers the skill new-project
tags: [trigger, new-project, positive]
max_turns: 2
timeout_seconds: 180
allowed_tools: [Skill, Read, Glob, Grep]
append_system_prompt: "Context for this round: you are in the repository of a Wicomm React app (Next 15, Tailwind v4, front end in web/, design-wicomm plugin enabled, design/design-system.json at the root). The project files are not available here: decide what to do from the request, without looking for files."
---

I'm starting a new internal React dashboard for the support team. Set up the project base in the Wicomm standard.
