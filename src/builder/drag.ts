// Dragging a chart to a place on the dashboard. Everything it does can also be done with buttons.
import { html } from "../draw/dom.ts";

/** How far the pointer goes before a press is a drag. */
const START = 6, EDGE = 48;
export type Place = { at: number; /** Where the mark goes, on the screen. */ mark: { left: number; top: number; width: number; height: number } };
type Asked = {
  root: HTMLElement;
  /** The places on the dashboard, and whether the pointer is over it. */
  placeAt(x: number, y: number): Place | undefined;
  drop(at: number): void;
};

/** Where something would go: before the first card that's after the pointer. Cards go across, and then down. */
export function placeIn(boxes: DOMRect[], board: DOMRect, x: number, y: number): Place | undefined {
  if (x < board.left || x > board.right || y < board.top || y > board.bottom) return;
  const found = boxes.findIndex(box => y < box.top || y <= box.bottom && x < (box.left + box.right) / 2), at = found < 0 ? boxes.length : found;
  const next = boxes[at], last = boxes[at - 1];
  // After the last one in a row, the mark stays in that row.
  const isAfter = !!last && (!next || next.top >= last.bottom && y <= last.bottom), near = isAfter ? last : next;
  if (!near) return { at, mark: { left: board.left + 8, top: board.top + 8, width: board.width - 16, height: 4 } };
  return { at, mark: { left: isAfter ? near.right + 4 : near.left - 8, top: near.top, width: 4, height: near.height } };
}

/** Makes `handle` something to drag. A press that doesn't move is left alone. */
export function draggable(handle: HTMLElement, name: () => string, { root, placeAt, drop }: Asked, isTouch: boolean) {
  handle.addEventListener("pointerdown", down => {
    if (down.button || !isTouch && down.pointerType === "touch") return; // There, a finger scrolls the list.
    const ghost = html("div", { class: "ed-ghost", "aria-hidden": true }, name()), mark = html("div", { class: "ed-mark", hidden: true }), done = new AbortController(), { signal } = done;
    let isOn = false, place: Place | undefined, last = down, turning = 0;
    const show = () => {
      place = placeAt(last.clientX, last.clientY); mark.hidden = !place;
      ghost.style.transform = `translate(${last.clientX + 12}px, ${last.clientY + 12}px)`;
      if (place) for (const [side, size] of Object.entries(place.mark)) mark.style.setProperty(side, `${size}px`);
    };
    // Near the top or bottom of the screen, the page moves along.
    const roll = () => {
      const { clientY: y } = last, by = y < EDGE ? y - EDGE : y > innerHeight - EDGE ? y - innerHeight + EDGE : 0;
      if (by) { scrollBy(0, by / 4); show(); }
      turning = requestAnimationFrame(roll);
    };
    const end = (isDrop: boolean) => {
      done.abort(); cancelAnimationFrame(turning); ghost.remove(); mark.remove(); root.removeAttribute("data-dragging");
      if (!isOn) return;
      // The press that started it would count as a click too.
      addEventListener("click", event => { event.stopPropagation(); event.preventDefault(); }, { capture: true, once: true, signal: AbortSignal.timeout(50) });
      if (isDrop && place) drop(place.at);
    };
    addEventListener("pointermove", event => {
      if (event.pointerId !== down.pointerId) return;
      last = event;
      if (!isOn) {
        if (Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY) < START) return;
        isOn = true; root.append(ghost, mark); root.setAttribute("data-dragging", ""); roll();
      }
      event.preventDefault(); show();
    }, { signal });
    addEventListener("pointerup", event => { if (event.pointerId === down.pointerId) end(true); }, { signal });
    addEventListener("pointercancel", () => end(false), { signal });
    addEventListener("keydown", event => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); end(false); } }, { signal, capture: true });
    if (down.pointerType !== "touch") down.preventDefault(); // Or it would select the words it goes over.
  });
}
