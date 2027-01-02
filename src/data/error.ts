/** A mistake the person building the page can fix. The message says how. */
export class SpecError extends Error { override name = "SpecError"; }
export const fail = (message: string): never => { throw new SpecError(message); };

export type Any = Record<string, unknown>;
export const isAny = (value: unknown): value is Any => typeof value === "object" && value !== null;

/** Whether a column is the app's own. The ones Scrutable adds start with a null, and messages leave them out. */
export const isGiven = (column: string) => !column.startsWith("\0");
/** Enough of a cell to find it. Someone may pass a message on, and a cell can have a whole page in it. */
export const brief = (text: string) => text.length > 80 ? `${text.slice(0, 80)}…` : text;
export const list = (names: Iterable<string>) => {
  const all = [...names];
  // A few settings more than a dozen are still worth reading. A long list of names isn't.
  return all.length > 15 ? `${all.slice(0, 12).join(", ")}, and ${all.length - 12} more` : all.join(", ") || "none";
};

/** The closest of these to a name, when it's close enough to be what someone meant. */
export function near(name: unknown, all: string[]) {
  const a = String(name).slice(0, 40).toLowerCase(), far = (b: string) => { let row = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) row = row.reduce<number[]>((now, _, j) => [...now, j ? Math.min(now[j - 1]! + 1, row[j]! + 1, row[j - 1]! + Number(a[i - 1] !== b[j - 1])) : i], []); return row.at(-1)!; };
  const [best] = all.map(name => [far(name.toLowerCase()), name] as const).sort((x, y) => x[0] - y[0]);
  return best && best[0] <= Math.max(1, a.length / 3) ? ` Did you mean "${best[1]}"?` : "";
}

/** Catches misspelled settings, which would otherwise be ignored. */
export function onlyThese(value: unknown, allowed: string[], where: string) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return fail(`${where} must be an object with these settings: ${list(allowed)}.`);
  for (const key of Object.keys(value)) if (!allowed.includes(key)) fail(`${where} has "${key}", which isn't a setting.${near(key, allowed)} It can have: ${list(allowed)}.`);
}
