// Small helpers for building the page. Text always goes in as text, never as HTML.
type Props = Record<string, string | number | boolean | undefined>;
type Child = Node | string | false | undefined;

function fill<E extends Element>(element: E, props: Props, children: Child[]) {
  for (const [name, value] of Object.entries(props)) if (value !== undefined && value !== false) element.setAttribute(name, value === true ? "" : String(value));
  element.append(...children.filter((c): c is Node | string => c !== false && c !== undefined));
  return element;
}
export const html = <T extends keyof HTMLElementTagNameMap>(tag: T, props: Props = {}, ...children: Child[]) =>
  fill(document.createElement(tag), props, children);
export const svg = <T extends keyof SVGElementTagNameMap>(tag: T, props: Props = {}, ...children: Child[]) =>
  fill(document.createElementNS("http://www.w3.org/2000/svg", tag), props, children);

export function button(act: (event: MouseEvent) => void, props: Props, ...children: Child[]) {
  const made = html("button", { type: "button", ...props }, ...children);
  made.addEventListener("click", act);
  return made;
}
/** What goes in a table. The first row holds the column names, and the first cell of the others names the row. */
export const tableParts = (caption: string, [head, ...body]: string[][]) => {
  /** A column of sentences, which needs more room than numbers and reads from the left. */
  const isWords = head!.map((_, i) => i > 0 && body.some(row => row[i]!.length > 24)), look = (i: number) => isWords[i] ? { class: "words" } : {};
  return [
    html("caption", {}, caption),
    html("thead", {}, html("tr", {}, ...head!.map((cell, i) => html("th", { scope: "col", ...look(i) }, cell)))),
    html("tbody", {}, ...body.map(([first, ...rest]) => html("tr", {}, html("th", { scope: "row" }, first), ...rest.map((cell, i) => html("td", look(i + 1), cell))))),
  ];
};
/** A button when there's something to choose, and plain text when there isn't. */
export const choice = (name: string, act: (() => void) | undefined, ...children: Child[]) =>
  act ? button(act, { class: name, "aria-pressed": "false" }, ...children) : html("div", { class: name }, ...children);

/** A name on the left and its number on the right. The colon is only for screen readers and copies, because the space between them already says it. */
export function writePair(text: Element, amount: Element, name: string, value: string) {
  if (text.textContent !== name + (value && ": ")) text.replaceChildren(name, ...value ? [html("span", { class: "said" }, ": ")] : []);
  write(amount, value);
}
/** Changes words only when they differ, because a browser lays out the page again even for the same ones. */
export const write = (element: Element, text: string) => { if (element.textContent !== text) element.textContent = text; };
/** The same for an attribute. A browser works out the look of a shape again even when nothing is different. */
export const set = (element: Element, name: string, value: string | number) => { if (element.getAttribute(name) !== String(value)) element.setAttribute(name, String(value)); };
/** The check mark on a chosen name. It's real text, so pictures have it too. Screen readers already hear "pressed". */
export const tick = () => html("span", { class: "tick", "aria-hidden": "true" }, "✓ ");

/** Splits text into lines that fit. A word that's too long for a line of its own is cut. `width` says how wide text is. */
export function linesOf(text: string, room: number, width: (text: string) => number) {
  const lines: string[] = [];
  for (let word of text.split(/\s+/)) {
    const last = lines.at(-1);
    if (last && width(`${last} ${word}`) <= room) { lines[lines.length - 1] = `${last} ${word}`; continue; }
    // From the start of the word, because measuring all that's left of a very long one for each letter freezes the page.
    if (width(word) > room) while (word.length > 1) {
      let end = 1;
      while (end < word.length && width(word.slice(0, end + 1)) <= room) end++;
      if (end === word.length) break;
      lines.push(word.slice(0, end)); word = word.slice(end);
    }
    lines.push(word);
  }
  return lines;
}

/** The page's text size, the charts' font and how wide each one is, while `drawAll` draws. */
let text: { rem: number; font?: string; widths: Map<Element, number> } | undefined;
/** Draws many charts, and asks for sizes only once. Asking after each chart would make the browser lay out the whole page again each time.
 * `prepare` writes whatever changes how wide a chart is, and gives back what to measure and how to draw it. */
export function drawAll(prepare: () => { sized?: Element; draw(): void }[]) {
  text = { rem: remOf(), widths: new Map() };
  try {
    const all = prepare();
    for (const { sized } of all) if (sized) text.widths.set(sized, sized.clientWidth);
    for (const { draw } of all) draw();
  } finally { text = undefined; }
}
/** How wide something is, in pixels, without its borders. */
export const widthOf = (element: Element) => text?.widths.get(element) ?? element.clientWidth;
const fontOf = (like: Element) => text?.font || getComputedStyle(like).fontFamily;

/** Says how wide text will be, in pixels. It leaves room for people who space letters and words wider, as WCAG 1.4.12 lets them. */
export function measure(like: Element, isSpaced = true) {
  const pen = document.createElement("canvas").getContext("2d")!, font = fontOf(like) || "sans-serif";
  if (text) text.font = font;
  return (text: string, size: number, weight = 400) => {
    pen.font = `${weight} ${size}px ${font}`;
    return pen.measureText(text).width + (isSpaced ? size * (0.12 * text.length + 0.16 * (text.split(" ").length - 1)) : 0);
  };
}

/** While the 508 checker moves focus through every control, nothing pops up. Hundreds of pop-ups would freeze the page. `isWalking` is for its way through a map, where the ring stays on the first place, because moving it to a thousand others takes seconds. */
export const quiet = { isOn: false, isWalking: false };
/** The page's text size, in pixels. */
export const remOf = () => text?.rem ?? parseFloat(getComputedStyle(document.documentElement).fontSize);

let made = 0;
export const newId = () => `scrutable-${++made}`;

/** Puts items in order. If the one with focus moves, focus moves with it. If it leaves, the nearest one gets focus. */
export function arrange(parent: Element, items: Element[]) {
  if (items.length === parent.children.length && items.every((item, i) => parent.children[i] === item)) return;
  const focused = (parent.getRootNode() as ShadowRoot).activeElement as HTMLElement | null;
  const place = focused ? [...parent.children].findIndex(item => item.contains(focused)) : -1;
  const held = focused ? items.findIndex(item => item.parentElement === parent && item.contains(focused)) : -1;
  // What has focus stays where it is, and the others move around it. Moving it would take its focus and close its tooltip.
  if (held >= 0) {
    const wanted = new Set(items);
    for (const child of [...parent.children]) if (!wanted.has(child)) child.remove();
    items[held]!.before(...items.slice(0, held)); items[held]!.after(...items.slice(held + 1));
    return;
  }
  // The ones at the start that are in place already aren't laid out again, which matters in a long list.
  const moved = items.findIndex((item, i) => parent.children[i] !== item), from = moved < 0 ? items.length : moved;
  for (const child of [...parent.children].slice(from)) child.remove();
  parent.append(...items.slice(from));
  if (!focused || place < 0) return;
  const nearest = () => [...items.slice(0, place + 1).reverse(), ...items.slice(place + 1)].map(item => item.matches("[tabindex], button") ? item as SVGElement : item.querySelector("button")).find(Boolean);
  const next = parent.contains(focused) ? focused : nearest() ?? parent.closest(".view")?.querySelector<HTMLElement>(".tools button:not(.filtered)");
  next?.focus({ preventScroll: true });
}

/** What choosing a name does. It's made here because one made while drawing would hold on to every row of that drawing, for as long as its own row stays. */
export const picks = (pick: ((name: string) => void) | undefined, name: string) => pick && (() => pick(name));

/** A row for each of these names. One that's there already stays, so it keeps focus and its parts can move from where they were. The rows of names that aren't in `all` go. */
export function reuse<Row>(rows: Map<string, Row>, names: string[], build: (name: string, i: number) => Row, all = names): Row[] {
  const stays = new Set(all);
  for (const name of rows.keys()) if (!stays.has(name)) rows.delete(name);
  return names.map((name, i) => { const row = rows.get(name) ?? build(name, i); rows.set(name, row); return row; });
}

/** The longest start of a name that fits, or nothing when only a few letters would. */
export function shorten(name: string, fits: (text: string) => boolean) {
  if (!name || fits(name)) return name;
  let end = 0, over = name.length;
  while (over - end > 1) { const half = (end + over) >> 1; if (fits(`${name.slice(0, half).trimEnd()}…`)) end = half; else over = half; }
  if (/[\uD800-\uDBFF]/.test(name[end - 1] ?? "")) end--; // An emoji is two of these, and half of one is an empty box.
  return end < 4 ? "" : `${name.slice(0, end).trimEnd()}…`;
}

/** Scrolls whatever is around something, so that it's back where it was. */
export function scrollBack(around: Element, by: number) {
  for (let e: Element | null = around; e && Math.abs(by) >= 1; e = e.parentElement ?? (e.getRootNode() as ShadowRoot).host ?? null)
    if (e.scrollHeight > e.clientHeight && (e === document.scrollingElement || /auto|scroll/.test(getComputedStyle(e).overflowY))) { e.scrollBy({ top: by, behavior: "instant" }); return; }
}
