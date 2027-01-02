// Writes settings as the code an app would have, for Setup code and the builder.
import { isAny } from "../data/error.ts";
import { linesOf } from "../draw/dom.ts";

/** As many letters as fit in a card that's half as wide as the dashboard. */
const WIDE = 56;
export const FROM = "@awrylabs/scrutable";
/** Shapes are large, so only their name is written. */
export const placeNames = new WeakMap<object, string>();

/** As JavaScript, on one line when it fits. */
export function write(value: unknown, indent = "", before = 0): string {
  if (!isAny(value)) return JSON.stringify(value);
  if (placeNames.has(value)) return placeNames.get(value)!;
  const isList = Array.isArray(value), [open, close, space] = isList ? ["[", "]", ""] : ["{", "}", " "], all = Object.entries(value).filter(([, v]) => v !== undefined);
  if (!all.length) return open + close;
  const parts = (inner: string) => all.map(([k, v]) => {
    const name = isList ? "" : `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}: `;
    return name + write(v, inner, name.length);
  });
  // JSON is never longer, and asking it first means each level is written only once.
  if (indent.length + before + JSON.stringify(value, (_, v) => placeNames.has(v) ? 0 : v).length <= WIDE) { const short = `${open}${space}${parts("").join(", ")}${space}${close}`; if (!short.includes("\n") && indent.length + before + short.length <= WIDE) return short; }
  const deeper = `${indent}  `;
  return `${open}\n${parts(deeper).map(part => `${deeper}${part},\n`).join("")}${indent}${close}`;
}
/** A comment, over as many lines as it needs. */
export const note = (text: string, indent = "") => linesOf(text, WIDE - indent.length - 3, line => line.length).map(line => `${indent}// ${line}\n`).join("");

/** In a page, the first would end the script that the code is in. The second are letters no one can see, which can make a line look like something else. */
export const safe = (code: string) => code.replace(/<(?=\/?script|!--)/gi, "\\x3c").replace(/[\x7f-\x9f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]|\udb40[\udc00-\udc7f]/g, letters => letters.split("").map(l => `\\u${l.charCodeAt(0).toString(16).padStart(4, "0")}`).join(""));

/** The shapes that come with Scrutable, by what one of them is called. */
export const PLACES: Record<string, string> = { "state": "usStates", "county": "usCounties", "metro area": "usMetroAreas", "congressional district": "usCongress" };
/** The line that loads some shapes, such as usStates. */
export const importOf = (name: string) => `import { ${name} } from "${FROM}/${name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}";\n`;
/** What people need before any of it works. */
export const START = note('This needs a build tool such as Vite, an empty <div id="charts"></div> on the page, and the package:') + note(`npm install ${FROM}`);
