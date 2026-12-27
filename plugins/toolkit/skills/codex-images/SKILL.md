---
name: codex-images
description: Generates art and images with the OpenAI Codex CLI on the user's Mac, on the ChatGPT plan instead of a paid API key — prompt built in blocks with an approved reference, small batches per generation, review and redo limits, record of prompts. Use when the user asks to create, redraw or edit an image, icon, illustration, sprite, banner, mockup picture or any art ("gera uma imagem", "faz a arte", "cria um ícone"). Not for diagrams, charts or simple SVG shapes, which are written as code.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Images with Codex

Codex draws, you direct: you write the prompt, pick the references, review the result and put the file in the project. A project with its own art rules (a doc, a skill, an approval register) follows those; this skill fills in what they don't say.

## Where it runs

**Only on the user's machine** (tested on macOS): Codex uses the ChatGPT sign-in saved there and spends the Codex limits of the plan. In the cloud it would need an API key billed per image, so don't set one up without the user's ok. Never copy `~/.codex/auth.json` off the machine.

- **You are Codex:** use your built-in image tool and skip the command below.
- **On the user's machine:** run the command below.
- **In a cloud thread:** prepare the prompt and the references first, then start a short session on the user's machine that only generates and returns the files (see "Bringing the file back"). With no way to reach the machine, hand over the prompt and say what is missing.

## The command

Work in a scratch folder with the reference and `prompt.txt`:

```bash
env -u OPENAI_API_KEY -u CODEX_API_KEY codex exec \
  --effort low --sandbox workspace-write --skip-git-repo-check \
  --json -o last.txt -i ref.png -- "$(cat prompt.txt)" < /dev/null > events.jsonl
```

- `env -u` keeps a key in the environment from billing the API.
- `-i` takes several files, so `--` has to come before the prompt.
- Model: the one in the user's Codex configuration; don't change it. Effort `low`: the prompt already carries the decisions.
- The prompt starts with `$imagegen`, says **exactly how many generations** to make, and ends by telling Codex to copy the file to a name you choose without opening it. An image that Codex opens goes back into its context and is paid for again on every call.
- Give the command a deadline of about 10 minutes. One image took 38 s in the test of 2026-12-27 (CLI 0.180.0); flags change, so check `codex exec --help` when one is refused.
- The original stays in `~/.codex/generated_images/<session>/` if the copy fails: look there before generating again.
- Size, quality and image model are not options of the tool: ask for the proportion in the prompt and resize afterwards. The test image came out 1254×1254 with no alpha.

## The prompt

Always attach **an approved image as the style reference**, and say what it is for: style, palette or identity. With no approved image yet, the first piece is the one that sets the style (see "Review"). Write the blocks in this order:

1. **What it is and what for:** "app icon", "hero banner of the clinic site".
2. **Subject:** object or person, action, the details that can't be missing.
3. **View and framing:** angle, how much of the frame it fills, nothing cropped.
4. **Style:** technique, outline, texture, palette, materials.
5. **Light:** where it comes from and how strong.
6. **Smallest size it has to read at.**
7. **Background and proportion:** the real scene, or for a cutout a flat pure `#FF00FF` (`#00FF00` when the subject has pink or purple).
8. **Leave out:** text, letters, frame, external shadow, extra objects.

For an **edit**, say what changes and list what stays the same. No real brand, living artist or known character as the style. Text inside an image comes out wrong often: add it in code.

**Families of icons:** up to 8 per generation, on a 4×2 sheet with equal cells and wide margins, then cut. It spends far less than one generation per icon.

**Cutting out:** the background never comes as the exact color (asked for `#FF00FF`, the test gave corners from `240,35,237` to `248,17,243`). Select it by how much the key color dominates (for magenta, `min(R,B) - G`), not by equality (fully transparent above 200, opaque below 60 worked on the test image), clean the color left on the outline, and check the result over a light and a dark background.

## Review

1. **One first piece per style**, and the user approves it before the rest. Images spend the Codex limits several times faster than a normal turn: say how many generations a batch needs, and ask before more than 10.
2. **You review every other piece** by opening the file: subject and count, anatomy, cropped edges, stray text, same style and light as the reference, legible at the smallest size it is used at, on the real background.
3. **Measure what can be measured:** size, proportion, alpha after the cutout, leftover key color at the edge.
4. **Redo only what failed**, with the approved piece as reference and the defect named in the prompt. At most 2 attempts per piece; after that, show what you have and ask.
5. Show the user every batch as one sheet, next to the current image when it replaces one. Replacing an image that is already published waits for the user's ok.

On a quota or sign-in error, stop, say what is done and when the limit renews if Codex told you. Don't switch to the paid API on your own.

## Bringing the file back

- Give the session on the machine the final prompt, the references and the number of generations. It draws and returns; the review is yours.
- Tested route: the session on the machine publishes the files as a **private** artifact, and the cloud thread reads them from it (`read_file`, up to 4 MiB per file). The same page shows the user the image next to its reference.
- Without artifacts, use a branch of **the project that will use the image**.
- Before pushing, check whether the repository is public: an unreleased image or prompt pushed there stays in the history even if deleted. In that case ask first.
- Final files go through the project's own path (folder, format, Git LFS, compression) and its normal PR.

## Record

Next to the image or in the project's art folder, keep the exact prompt, the references, the date, the tool ("OpenAI Codex, built-in image generation") and the number of attempts. It is what lets the next piece come out in the same style. Discarded attempts don't go into the repository.
