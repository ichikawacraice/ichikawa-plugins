# skill-packs

The one plugin to install: it ships no skill and depends on `toolkit` and on every skill pack the kit uses. The list and the install commands live in the [toolkit README](../toolkit/README.md).

It exists apart from `toolkit` because Claude Code refuses to load a plugin when a project turns off one of its dependencies. A project that turns off a pack sees `skill-packs` as failed to load, which costs nothing, while `toolkit` and the other packs keep working.
