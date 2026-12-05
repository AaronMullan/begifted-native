export type NameParts = { first: string; last: string };

/** `profiles.full_name` is always first + last, so its readers need no change. */
export function joinName({ first, last }: NameParts): string {
  return [first.trim(), last.trim()].filter(Boolean).join(" ");
}

/**
 * Splits a single name string at the first whitespace, matching the
 * `split_full_name` SQL function. Only for names that arrived as one string;
 * it is wrong for two-word first names.
 */
export function splitFullName(fullName: string): NameParts {
  const trimmed = fullName.trim();
  const match = /^(\S+)\s*(.*)$/.exec(trimmed);
  return match
    ? { first: match[1], last: match[2].trim() }
    : { first: "", last: "" };
}

/** The columns a name write sends, keeping all three in step. */
export function nameColumns(name: NameParts) {
  const first = name.first.trim();
  const last = name.last.trim();
  return {
    first_name: first || null,
    last_name: last || null,
    full_name: joinName(name) || null,
  };
}
