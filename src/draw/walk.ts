// Moves focus through the places on a map with the keyboard. The map is one stop for Tab.
import { arrange, html, quiet, set, svg } from "./dom.ts";
import type { Settled } from "./view.ts";

type Walk = {
  title: string;
  /** Where each one that's drawn is. */
  middles(): (readonly [name: string, at: readonly [x: number, y: number]])[];
  /** The shape of one, for the outline around it when it has focus. */
  outline(name: string): string;
  pick(name: string): void;
  /** What goes over all of them, such as the arrows between them. */
  top?: SVGElement | undefined;
};
/** One that's drawn: its shape and its name, in a group that's a button when there's something to choose. */
type Part<Tag extends "path" | "circle"> = { group: SVGGElement; shape: SVGElementTagNameMap[Tag]; text: SVGTextElement };
/** `tag` is what kind of shape each one is. */
export function walker<Tag extends "path" | "circle">(tag: Tag, { title, middles, outline, pick, top }: Walk) {
  const picture = svg("svg", { role: "group", "data-walk": true, "aria-label": `Map: ${title}. Use the arrow keys, or type the start of a name.` }), rings = ["halo", "focus"].map(name => svg("path", { class: name, "data-decoration": true })), over = svg("g", {}, ...rings), stage = svg("g"), element = html("div", { class: "map" }, picture);
  picture.append(stage);
  /** In order by name, and the name of each group. */
  const parts = new Map<string, Part<Tag>>(), named = new Map<Element | null, string>();
  let current: string | undefined;

  /** Only one place is in the Tab order at a time, or getting past a map would take one press for each. Arrow keys go to the others. */
  const goTo = (name: string, isFocused = true) => { parts.get(current ?? name)!.group.setAttribute("tabindex", "-1"); current = name; parts.get(name)!.group.setAttribute("tabindex", "0"); if (isFocused) parts.get(name)!.group.focus({ preventScroll: quiet.isWalking }); };
  const nameAt = (target: Element) => named.get(target.closest(".place"));
  /** The nearest place in a direction. One that's more to the side counts as farther, but a hexagon that touches at an angle still comes before the one two rows straight up. That needs a weight under 1.73. At 1.5, Up from Missouri would go to Illinois and not Iowa. */
  function beside(name: string, dx: number, dy: number) {
    const all = middles(), [x, y] = all.find(([key]) => key === name)![1];
    return all.flatMap(([key, [px, py]]) => { const along = (px - x) * dx + (py - y) * dy, side = Math.abs((px - x) * dy + (py - y) * dx); return along > 1 && side < 2 * along ? [{ key, far: along + 1.7 * side }] : []; }).sort((a, b) => a.far - b.far)[0]?.key;
  }
  /** What has been typed, for a moment. Typing one letter again goes to the next name with it. */
  let typed = "", typedAt = 0;
  // Arrow keys follow the map, so they can miss a place that's inside another. Page Up and Page Down go through every name in order.
  picture.addEventListener("keydown", event => {
    const { key } = event, way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
    if (event.altKey || event.ctrlKey || event.metaKey || current === undefined) return;
    const order = [...parts].flatMap(([name, { group }]) => group.isConnected ? [name] : []), at = order.indexOf(current), turn = (n: number) => order[(n + order.length) % order.length]!, isTyping = !!typed && event.timeStamp - typedAt < 800;
    if (key === "Enter" || key === " " && !isTyping) { event.preventDefault(); if (!event.repeat) pick(current); return; }
    let to = way ? beside(current, way[0]!, way[1]!) : key === "Home" ? order[0] : key === "End" ? order.at(-1) : key === "PageDown" ? turn(at + 1) : key === "PageUp" ? turn(at - 1) : undefined;
    if (key.length === 1) {
      const letter = key.toLowerCase();
      typed = isTyping && typed !== letter ? typed + letter : letter; typedAt = event.timeStamp;
      // A longer start can still be the name that's there now.
      to = order.map((_, i) => turn(at + i + (typed.length > 1 ? 0 : 1))).find(name => name.toLowerCase().startsWith(typed));
    }
    if (way || to || key === " ") event.preventDefault();
    if (to) goTo(to);
  });
  // The picture can't listen for focus itself. Chromium would let a click on empty land give it focus, and close a tooltip.
  element.addEventListener("focusin", event => { const name = nameAt(event.target as Element); if (name !== undefined && name !== current) goTo(name, false); markFocus(); });
  element.addEventListener("focusout", markFocus);
  /** The outline of the place with focus goes over its neighbors, or they'd cover half of it. */
  function markFocus() {
    if (quiet.isWalking) return;
    const on = current !== undefined && parts.get(current)!.group.matches(":focus-visible");
    over.toggleAttribute("hidden", !on);
    if (on) for (const ring of rings) ring.setAttribute("d", outline(current!));
  }

  return {
    element, picture, /** Everything in the picture, to move it together. */ stage, parts, nameAt,
    /** Gives focus to one of them, or to the one that Tab goes to. */
    focusOn(name = current) { if (name !== undefined) goTo(parts.get(name)?.group.isConnected ? name : current!); },
    /** Forgets them all, for a map of other places. */
    clear() { parts.clear(); named.clear(); current = undefined; },
    /** Says what one is and whether it's chosen, and makes it the first time. They have to come in order by name. */
    mark(name: string, said: string, { kept, pick: canPick }: Settled, opens = false) {
      let part = parts.get(name);
      if (!part) {
        const shape = svg(tag), text = svg("text", { "aria-hidden": "true" }), group = svg("g", { class: "place", tabindex: -1, role: canPick ? "button" : "img" }, shape, text);
        parts.set(name, part = { group, shape, text }); named.set(group, name);
        group.addEventListener("click", () => pick(name));
      }
      const { group } = part, isChosen = kept.has(name);
      group.classList.toggle("chosen", isChosen);
      set(group, "aria-label", said);
      // One that opens the next level isn't a switch that stays on.
      if (canPick) { if (opens && !isChosen) group.removeAttribute("aria-pressed"); else set(group, "aria-pressed", String(isChosen)); }
      return part;
    },
    /** Puts them in the picture, apart from any that are filtered out. The ones with a higher `level` are over the others. */
    show(back: Element, level: (name: string) => number, isIn = (_: string) => true) {
      const all = [...parts].filter(([name]) => isIn(name)), hadFocus = picture.contains((picture.getRootNode() as ShadowRoot).activeElement), isGone = current === undefined || !isIn(current);
      arrange(stage, [back, ...all.sort(([a], [b]) => level(a) - level(b)).map(([, p]) => p.group), ...top ? [top] : [], over]);
      if (isGone) { const first = [...parts.keys()].find(isIn); if (first !== undefined) goTo(first, hadFocus); }
      markFocus();
    },
  };
}
