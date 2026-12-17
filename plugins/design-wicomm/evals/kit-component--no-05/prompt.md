---
name: kit-component--no-05
description: does not trigger the skill kit-component
tags: [trigger, kit-component, negative]
max_turns: 2
timeout_seconds: 180
allowed_tools: [Skill, Read, Glob, Grep]
append_system_prompt: "Context for this round: you are in the repository of a Wicomm React app (Next 15, Tailwind v4, front end in web/, design-wicomm plugin enabled, design/design-system.json at the root). The project files are not available here: decide what to do from the request, without looking for files."
---

Update all the system components to the registry's new version, and the base along with them.
