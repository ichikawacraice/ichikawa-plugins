// An item's area: the files and folders the owner declares it will touch.
// Paths are always relative to the repository root; a folder ends in `/`.

// The plan's file lines. The Portuguese labels stay readable: plans written before the English kit live in users' repos.
const FILE_LINE = /^\s*-\s*(?:Create|Modify|Test|Criar|Mudar|Teste):\s*(.*)$/;
const PATH_IN_BACKTICKS = /`([^`]+)`/g;
const LINE_SUFFIX = /:\d+(?:-\d+)?$/;

/** The paths from a plan's `- Create:`, `- Modify:` and `- Test:` lines, without duplicates and in order. */
export function areaFromPlan(text) {
  const found = [];
  for (const line of String(text).split('\n')) {
    const m = FILE_LINE.exec(line);
    if (!m) continue;
    // Only the first path in backticks is the file; the rest is commentary.
    const first = [...m[1].matchAll(PATH_IN_BACKTICKS)][0];
    if (first) found.push(first[1].replace(LINE_SUFFIX, ''));
  }
  return normalizeArea(found);
}

/** Strips leading `./` and spaces, turns Windows `\` into `/`; removes empty entries and duplicates. A folder already ends in `/`. */
export function normalizeArea(entries) {
  const seen = new Set();
  for (const raw of entries) {
    const path = String(raw).trim().replace(/\\/g, '/').replace(/^(\.\/)+/, '');
    if (path) seen.add(path);
  }
  return [...seen];
}

/** The area entry that matches the path (the same file, or a folder prefix), or null. */
export function touchesArea(relativePath, area) {
  return (area ?? []).find((entry) => (entry.endsWith('/') ? relativePath.startsWith(entry) : relativePath === entry)) ?? null;
}
