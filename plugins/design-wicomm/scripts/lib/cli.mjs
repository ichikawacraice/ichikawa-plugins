/** Fails loudly on a flag the script does not know, so an old or mistyped flag is never silently ignored. */
export function rejectUnknownFlags(args, known) {
  const unknown = args.filter((a) => a.startsWith("--") && !known.includes(a));
  if (unknown.length) throw new Error(`unknown flag: ${unknown.join(", ")} — accepted: ${known.join(", ")}`);
}
