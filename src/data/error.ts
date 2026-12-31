/** A mistake the person building the page can fix. The message says how. */
export class SpecError extends Error { override name = "SpecError"; }
export const fail = (message: string): never => { throw new SpecError(message); };

/** Whether a column is the app's own. The ones Scrutable adds start with a null, and messages leave them out. */
export const isGiven = (column: string) => !column.startsWith("\0");
export const list = (names: Iterable<string>) => {
  const all = [...names];
  // A few settings more than a dozen are still worth reading. A long list of names isn't.
  return all.length > 15 ? `${all.slice(0, 12).join(", ")}, and ${all.length - 12} more` : all.join(", ") || "none";
};

/** Catches misspelled settings, which would otherwise be ignored. */
export function onlyThese(value: unknown, allowed: string[], where: string) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return fail(`${where} must be an object with these settings: ${list(allowed)}.`);
  for (const key of Object.keys(value)) if (!allowed.includes(key)) fail(`${where} has "${key}", which isn't a setting. It can have: ${list(allowed)}.`);
}
