// Reads and changes what's inside some settings.
import { isAny, type Any } from "../data/error.ts";

/** What's at a place, such as "target.min". */
export const at = (view: Any, key: string) => key.split(".").reduce<unknown>((inside, part) => isAny(inside) ? inside[part] : undefined, view);
/** The same settings with one changed. Without a value, it's gone, and so is what it was in when nothing else is there. */
export function put<T extends Any>(view: T, key: string, value: unknown): T {
  const [first, ...rest] = key.split("."), inside = rest.length ? put(isAny(view[first!]) ? view[first!] as Any : {}, rest.join("."), value) : value, { [first!]: _, ...others } = view;
  const isGone = inside === undefined || rest.length && !Object.keys(inside as object).length;
  return (isGone ? others : { ...view, [first!]: inside }) as T;
}
/** Whether some settings have a column in them. */
export const uses = (value: unknown, name: string): boolean => value === name || isAny(value) && Object.entries(value).some(([key, inside]) => key !== "title" && uses(inside, name));
