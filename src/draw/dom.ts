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

let made = 0;
export const newId = () => `scrutable-${++made}`;

/** Puts items in order without losing the reader's place when the focused one moves. */
export function arrange(parent: Element, items: Element[]) {
  if (items.length === parent.children.length && items.every((item, i) => parent.children[i] === item)) return;
  const focused = (parent.getRootNode() as ShadowRoot).activeElement as HTMLElement | null;
  parent.replaceChildren(...items);
  if (focused && parent.contains(focused)) focused.focus({ preventScroll: true });
}
