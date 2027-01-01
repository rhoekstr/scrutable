// Turns a chart on the page into a picture file. It copies what's really drawn, so every kind of chart works the same way.
// Pictures are drawn straight onto a canvas, so a site doesn't have to loosen its security rules.
import { isShown, readColor } from "../check/measure.ts";
import { isDots, markOf, pattern, type Texture } from "./texture.ts";
import { svg } from "./dom.ts";
import { toGif } from "./gif.ts";

type Matrix = [number, number, number, number, number, number];
/** How a part appears in a moving picture: uncovered from one side to the other, growing out from the middle of this box, standing up from the bottom of it, or sliding `by` this much to its place. */
type Grow = { way: "across" | "back" | "up" | "down" | "out" | "rise" | "slide"; by: number; x: number; y: number; width: number; height: number };
type Mark = { matrix: Matrix; grow?: Grow } & (
  | { text: string; color: string; size: string; weight: string; family: string; anchor: "start" | "middle" | "end"; /** How wide its outline is, when that's all there is to draw. */ halo?: number }
  | { path: string; fill: string; /** How solid the fill is, from 0 to 1. */ solid: number; stroke: string; width: number; dash: string; texture?: { name: Texture; color: string } });
export type Picture = { width: number; height: number; background: string; title: string; words: string; marks: Mark[] };

const EDGE = 16, GAP = 8;
/** A moving picture takes this long to grow, in hundredths of a second, and a GIF has a frame for every few of them. It's slower than on the page, because it only plays once. */
const LONG = 120, FRAME = 5;

/** Copies these parts of the page, one under the other. */
export function copyPicture(blocks: Element[], background: string, title: string, words: string): Picture {
  const shown = blocks.filter(isShown), first = shown[0] as HTMLElement;
  // The page may be drawn larger or smaller than its real size, by zoom or a transform.
  const scale = first.getBoundingClientRect().width / first.offsetWidth || 1;
  const left = Math.min(...shown.map(b => b.getBoundingClientRect().left)), marks: Mark[] = [];
  let width = 0, y = EDGE;
  for (const block of shown) {
    const box = block.getBoundingClientRect();
    const x = left - EDGE * scale, top = box.top - y * scale, growing = new Map<Element, Grow>();
    // Buttons, and the charts that a row opens, are left out.
    for (const element of [block, ...block.querySelectorAll(":not(:scope [data-aside], :scope [data-aside] *)")]) if (isShown(element)) {
      const whole = element.closest("[data-grow]"), copied = copy(element, x, top, scale);
      if (whole && !growing.has(whole)) { const b = whole.getBoundingClientRect(); growing.set(whole, { way: whole.getAttribute("data-grow") as "across", by: number(whole, "data-by") * ((whole as SVGGraphicsElement).getScreenCTM?.()?.a ?? 1) / scale, x: (b.left - x) / scale, y: (b.top - top) / scale, width: b.width / scale, height: b.height / scale }); }
      marks.push(...whole ? copied.map(mark => ({ ...mark, grow: growing.get(whole)! })) : copied);
    }
    width = Math.max(width, (box.right - left) / scale); y += box.height / scale + GAP;
  }
  return { width: Math.ceil(width + EDGE * 2), height: Math.ceil(y - GAP + EDGE), background, title, words, marks };
}

function copy(element: Element, x: number, y: number, scale: number): Mark[] {
  if (element.closest("caption, .said, .rowed:not(.stacked) .what")) return []; // Only for screen readers.
  const style = getComputedStyle(element), { fontSize: size, fontWeight: weight, fontFamily: family } = style;
  const name = element.getAttribute("data-texture") as Texture | null, texture = name ? { name, color: (style.getPropertyValue("--texture") || style.getPropertyValue("--background")).trim() } : undefined;
  if (element instanceof SVGGraphicsElement) {
    const { a, b, c, d, e, f } = element.getScreenCTM()!, matrix = [a, b, c, d, e - x, f - y].map(v => v / scale) as Matrix;
    if (element instanceof SVGTextElement) {
      // A name on more than one line has a piece for each, with its own place.
      const all = (element.childElementCount ? [...element.children].filter(line => line.textContent!.trim()) : [element]).map(line => ({ matrix: moved(matrix, number(line, "x"), number(line, "y")), text: line.textContent!, color: style.fill, size, weight, family, anchor: style.textAnchor as "start" }));
      return style.stroke === "none" ? all : [...all.map(mark => ({ ...mark, color: style.stroke, halo: parseFloat(style.strokeWidth) })), ...all];
    }
    const path = outline(element);
    return path ? [{ matrix, path, ...(texture ? { fill: "none", texture } : { fill: style.fill }), solid: parseFloat(style.fillOpacity), stroke: style.stroke, width: parseFloat(style.strokeWidth), dash: style.strokeDasharray.replaceAll("px", "") }] : [];
  }
  const marks: Mark[] = [], box = element.getBoundingClientRect(), at = (left: number, top: number): Matrix => [1, 0, 0, 1, (left - x) / scale, (top - y) / scale];
  const isPill = element.matches(".pill"); // Its box holds its words, and a clear one still has an outline.
  if (isPill || (!element.childNodes.length || element.matches("[data-decoration]")) && readColor(style.backgroundColor)?.alpha !== 0) {
    // The middle of its border is half a border in from its edge, and so is everything under it.
    const edge = style.borderTopStyle === "none" ? 0 : parseFloat(style.borderTopWidth), half = edge / 2, wide = box.width / scale - edge, high = box.height / scale - edge, round = style.borderTopLeftRadius;
    const r = Math.max(0, Math.min(round.endsWith("%") ? Infinity : parseFloat(round) - half, wide / 2, high / 2));
    const fill: Mark = { matrix: at(box.left, box.top), path: roundBox(half, half, Math.max(0, wide), Math.max(0, high), r), fill: style.backgroundColor, solid: 1, stroke: "none", width: 0, dash: "none" };
    marks.push(fill);
    // Without the setting, the pattern is there and doesn't show.
    if (texture && !["none", "normal"].includes(getComputedStyle(element, "::after").content)) marks.push({ ...fill, fill: "none", texture });
    if (edge) marks.push({ ...fill, fill: "none", stroke: style.borderTopColor, width: edge, dash: style.borderTopStyle === "dashed" ? `${2 * edge} ${2 * edge}` : "none" });
  }
  if (element.matches("th, td") && parseFloat(style.borderBottomWidth))
    marks.push({ matrix: at(box.left, box.bottom), path: `M0 0H${box.width / scale}`, fill: "none", solid: 1, stroke: style.borderBottomColor, width: parseFloat(style.borderBottomWidth), dash: "none" });
  for (const node of element.childNodes) if (node instanceof Text) for (const line of lines(node, `${weight} ${size} ${family}`, scale))
    // Digits can change width in a picture, so a column of numbers is placed by the edge it lines up on.
    marks.push({ matrix: at(style.textAlign === "end" ? line.right : line.x, line.y), text: line.text, color: style.color, size, weight, family, anchor: style.textAlign === "end" ? "end" : "start" });
  return marks;
}

const number = (e: Element, name: string) => Number(e.getAttribute(name) ?? 0);
/** A box with round corners, from its top left. */
const roundBox = (x: number, y: number, wide: number, high: number, r: number) => { const turn = (x: number, y: number) => `a${r} ${r} 0 0 1 ${x} ${y}`; return `M${x + r} ${y}h${wide - 2 * r}${turn(r, r)}v${high - 2 * r}${turn(-r, r)}h${2 * r - wide}${turn(-r, -r)}v${2 * r - high}${turn(r, -r)}Z`; };
const moved = ([a, b, c, d, e, f]: Matrix, x: number, y: number): Matrix => [a, b, c, d, a * x + c * y + e, b * x + d * y + f];
function outline(e: Element) {
  const n = (name: string) => number(e, name);
  if (e.tagName === "path") return e.getAttribute("d")!;
  if (e.tagName === "line") return `M${n("x1")} ${n("y1")}L${n("x2")} ${n("y2")}`;
  if (e.tagName === "circle") return `M${n("cx") - n("r")} ${n("cy")}a${n("r")} ${n("r")} 0 1 0 ${2 * n("r")} 0a${n("r")} ${n("r")} 0 1 0 ${-2 * n("r")} 0Z`;
  if (e.tagName === "rect") return roundBox(n("x"), n("y"), n("width"), n("height"), n("rx"));
  // Leaving a shape out without a word would make the picture wrong.
  if (e instanceof SVGGeometryElement) throw new Error(`Pictures can't copy <${e.tagName}> yet.`);
  return "";
}

/** Splits text into the lines the page wrapped it to, each with its left edge and baseline. */
function lines(node: Text, font: string, scale: number) {
  const range = document.createRange(), found: { text: string; x: number; right: number; y: number; top: number }[] = [];
  const pen = document.createElement("canvas").getContext("2d")!;
  pen.font = font;
  const rise = pen.measureText("x").fontBoundingBoxAscent * scale;
  const place = (from: number, text: string) => { range.setStart(node, from); range.setEnd(node, from + text.length); return range.getClientRects(); };
  const add = (from: number, text: string, space: string) => {
    const box = place(from, text)[0], last = found.at(-1);
    if (!box) return;
    if (!last || Math.abs(last.top - box.top) >= 2) { found.push({ text, x: box.left, right: box.right, y: box.top + rise, top: box.top }); return; }
    last.text += space + text;
    last.right = Math.max(last.right, box.right);
    last.x = Math.min(last.x, box.left); // In a right-to-left name, the next word is further left.
  };
  for (const { index, 0: word } of node.data.matchAll(/\S+/g)) {
    if (place(index, word).length < 2) { add(index, word, " "); continue; }
    // A long word can wrap in the middle.
    let from = index;
    for (const letter of word) { add(from, letter, from === index ? " " : ""); from += letter.length; }
  }
  return found;
}

/** Every pattern in a picture, with a name of its own for each color it's drawn in. */
function texturesIn(marks: Mark[]) {
  const found = new Map<string, { id: string; name: Texture; color: string }>(), ids = new Set<string>();
  for (const m of marks) if ("texture" in m && m.texture && !found.has(keyOf(m.texture))) {
    const { name, color } = m.texture, id = ids.has(name) ? `${name}-${ids.size}` : name;
    ids.add(id); found.set(keyOf(m.texture), { id, name, color });
  }
  return found;
}
const keyOf = ({ name, color }: { name: Texture; color: string }) => `${name} ${color}`;

/** Leaves room for thick lines at the edges of what's being uncovered. */
const ROOM = 9;
/** Plays once, and not at all for someone who asked their device for less movement. */
const STYLE = `@keyframes wipe { from { transform: scaleX(0); } } @keyframes rise { from { transform: scaleY(0); } } @keyframes out { from { transform: scale(0); } } @keyframes slide { from { transform: translateX(var(--by)); } }
.across, .back { transform-box: fill-box; animation: wipe ${LONG * 10}ms ease-in-out both; } .up, .down { transform-box: fill-box; animation: rise ${LONG * 10}ms ease-in-out both; } .across, .down { transform-origin: 0 0; } .back { transform-origin: 100% 0; } .up { transform-origin: 0 100%; } .out { animation: out ${LONG * 10}ms ease-in-out both; } .rise { animation: rise ${LONG * 10}ms ease-in-out both; } .slide { animation: slide ${LONG * 10}ms ease-in-out both; }
@media (prefers-reduced-motion: reduce) { .across, .back, .up, .down, .out, .rise, .slide { animation: none; } }`;

const isCover = ({ way }: Grow) => !["out", "rise", "slide"].includes(way);
/** `moves` makes a picture that grows when it's opened. */
export function toSvg({ width, height, background, title, words, marks }: Picture, moves = false): Blob {
  const grows = [...new Set(marks.flatMap(m => moves && m.grow ? [m.grow] : []))], held = new Map(grows.map((grow, i) => {
    if (isCover(grow)) return [grow, svg("g", { "clip-path": `url(#grow-${i})` })];
    const group = svg("g", { class: grow.way });
    group.style.setProperty("--by", `${grow.by}px`);
    group.style.transformOrigin = `${grow.x + grow.width / 2}px ${grow.y + grow.height / (grow.way === "rise" ? 1 : 2)}px`; // As an attribute, a strict page would block it.
    return [grow, group];
  }));
  const covers = grows.flatMap((g, i) => !isCover(g) ? [] : [svg("clipPath", { id: `grow-${i}` }, svg("rect", { class: g.way, x: g.x - ROOM, y: g.y - ROOM, width: g.width + 2 * ROOM, height: g.height + 2 * ROOM }))]);
  const textures = texturesIn(marks), picture = svg("svg", { width, height, viewBox: `0 0 ${width} ${height}`, role: "img" },
    svg("title", {}, title), svg("desc", {}, words), svg("defs", {}, ...[...textures.values()].map(({ id, name, color }) => pattern(name, id, color)), ...covers), ...(grows.length ? [svg("style", {}, STYLE)] : []), svg("rect", { width, height, fill: background }),
    ...new Set(marks.map(m => { const drawn = draw(m), group = m.grow && held.get(m.grow); group?.append(drawn); return group ?? drawn; })));
  function draw(m: Mark) {
      const transform = `matrix(${m.matrix.map(v => +v.toFixed(3)).join(" ")})`;
      return "text" in m ? svg("text", { transform, ...(m.halo ? { fill: "none", stroke: m.color, "stroke-width": m.halo, "stroke-linejoin": "round" } : { fill: m.color }), "font-size": m.size, "font-weight": m.weight, "font-family": m.family, "text-anchor": m.anchor }, m.text)
        : svg("path", { transform, d: m.path, fill: m.texture ? `url(#${textures.get(keyOf(m.texture))!.id})` : m.fill, "fill-opacity": m.solid < 1 && m.solid, stroke: m.stroke, "stroke-width": m.width, "stroke-dasharray": m.dash, "stroke-linejoin": "round" });
  }
  // XML doesn't allow these control characters, and a file with one won't open.
  return new Blob([new XMLSerializer().serializeToString(picture).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "")], { type: "image/svg+xml" });
}

export function toPng(picture: Picture): Promise<Blob> {
  const { canvas, paint } = easel(picture);
  paint(1);
  return new Promise((done, failed) => canvas.toBlob(blob => blob ? done(blob) : failed(new Error("The picture couldn't be made.")), "image/png"));
}

export function toMovingGif(picture: Picture): Promise<Blob> {
  const { canvas: { width, height }, pen, paint } = easel(picture), at = (share: number) => { paint(share); return pen.getImageData(0, 0, width, height).data; };
  async function* frames() {
    for (let time = 0; time <= LONG; time += FRAME) {
      yield at(time / LONG);
      await new Promise(done => setTimeout(done)); // Lets the page answer clicks in between.
    }
  }
  return toGif({ width, height, delay: FRAME, words: `${picture.title}. ${picture.words}`, frames: frames(), last: at(1) });
}

/** Its words are for people, so the menu shows them. */
export class TooLarge extends Error { override message = "The chart is too large for this kind of picture. Download an SVG instead"; }
/** A canvas, and a way to paint a picture on it when it has grown this much of the way. */
function easel({ width, height, background, marks }: Picture) {
  const canvas = document.createElement("canvas");
  // Browsers give back an empty canvas past a certain size, without an error. A very long chart gets a picture that's less sharp.
  const sharp = [2, 1].find(sharp => Math.max(width, height) * sharp <= 32_000 && width * height * sharp ** 2 <= 1e8);
  if (!sharp) throw new TooLarge();
  canvas.width = width * sharp; canvas.height = height * sharp;
  const pen = canvas.getContext("2d", { willReadFrequently: true })!, tiles = tilesFor(marks, pen, sharp);
  pen.scale(sharp, sharp); pen.lineJoin = "round";
  return { canvas, pen, paint(time: number) {
    const share = time * time * (3 - 2 * time);
    pen.fillStyle = background;
    pen.fillRect(0, 0, width, height);
    for (const m of marks) {
      pen.save();
      if (m.grow && share < 1) {
        const { way, by, x, y, width, height } = m.grow, isTall = way === "up" || way === "down", wide = (width + 2 * ROOM) * (isTall ? 1 : share), tall = (height + 2 * ROOM) * (isTall ? share : 1), middle = [x + width / 2, y + height / 2] as const;
        if (way === "out") { pen.translate(...middle); pen.scale(share, share); pen.translate(-middle[0], -middle[1]); }
        else if (way === "rise") { pen.translate(0, y + height); pen.scale(1, share); pen.translate(0, -y - height); }
        else if (way === "slide") pen.translate(by * (1 - share), 0);
        else { const cover = new Path2D(); cover.rect(way === "back" ? x + width + ROOM - wide : x - ROOM, way === "up" ? y + height + ROOM - tall : y - ROOM, wide, tall); pen.clip(cover); }
      }
      pen.transform(...m.matrix);
      paintOne(pen, m, tiles);
      pen.restore();
    }
  } };
}
function paintOne(pen: CanvasRenderingContext2D, m: Mark, tiles: Map<string, CanvasPattern>) {
  if ("text" in m) {
    pen.font = `${m.weight} ${m.size} ${m.family}`; pen.fillStyle = m.color; pen.textAlign = m.anchor === "middle" ? "center" : m.anchor;
    if (m.halo) { pen.strokeStyle = m.color; pen.lineWidth = m.halo; pen.setLineDash([]); pen.strokeText(m.text, 0, 0); } else pen.fillText(m.text, 0, 0);
    return;
  }
  const path = new Path2D(m.path);
  if (m.fill !== "none") { pen.globalAlpha = m.solid; pen.fillStyle = m.fill; pen.fill(path); pen.globalAlpha = 1; }
  if (m.texture) { pen.globalAlpha = m.solid; pen.fillStyle = tiles.get(keyOf(m.texture))!; pen.fill(path); pen.globalAlpha = 1; }
  if (m.stroke !== "none") { pen.strokeStyle = m.stroke; pen.lineWidth = m.width; pen.setLineDash(m.dash === "none" ? [] : m.dash.split(/[\s,]+/).map(Number)); pen.stroke(path); }
}
function tilesFor(marks: Mark[], pen: CanvasRenderingContext2D, sharp: number): Map<string, CanvasPattern> {
  return new Map([...texturesIn(marks)].map(([key, { name, color }]) => {
    const tile = document.createElement("canvas"), small = tile.getContext("2d")!, { d, wide, thick } = markOf(name);
    tile.width = tile.height = wide * sharp;
    small.scale(sharp, sharp); small.strokeStyle = color; small.lineWidth = thick; small.lineCap = isDots(name) ? "round" : "butt"; small.stroke(new Path2D(d));
    const made = pen.createPattern(tile, "repeat")!;
    made.setTransform(new DOMMatrix().scale(1 / sharp));
    return [key, made];
  }));
}
