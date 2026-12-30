// Turns a chart on the page into a picture file. It copies what's really drawn, so every kind of chart works the same way.
// Pictures are drawn straight onto a canvas, so a site doesn't have to loosen its security rules.
import { isShown, readColor } from "../check/measure.ts";
import { drawTexture, pattern, THICK, TILE, type Texture } from "./texture.ts";
import { svg } from "./dom.ts";

type Matrix = [number, number, number, number, number, number];
type Mark = { matrix: Matrix } & (
  | { text: string; color: string; size: string; weight: string; family: string; anchor: "start" | "middle" | "end"; /** How wide its outline is, when that's all there is to draw. */ halo?: number }
  | { path: string; fill: string; stroke: string; width: number; dash: string; texture?: { name: Texture; color: string } });
export type Picture = { width: number; height: number; background: string; title: string; words: string; marks: Mark[] };

const EDGE = 16, GAP = 8;

/** Copies these parts of the page, one under the other. */
export function copyPicture(blocks: Element[], background: string, title: string, words: string): Picture {
  const shown = blocks.filter(isShown), first = shown[0] as HTMLElement;
  // The page may be drawn larger or smaller than its real size, by zoom or a transform.
  const scale = first.getBoundingClientRect().width / first.offsetWidth || 1;
  const left = Math.min(...shown.map(b => b.getBoundingClientRect().left)), marks: Mark[] = [];
  let width = 0, y = EDGE;
  for (const block of shown) {
    const box = block.getBoundingClientRect();
    for (const element of [block, ...block.querySelectorAll("*")]) if (isShown(element)) marks.push(...copy(element, left - EDGE * scale, box.top - y * scale, scale));
    width = Math.max(width, (box.right - left) / scale); y += box.height / scale + GAP;
  }
  return { width: Math.ceil(width + EDGE * 2), height: Math.ceil(y - GAP + EDGE), background, title, words, marks };
}

function copy(element: Element, x: number, y: number, scale: number): Mark[] {
  if (element.tagName === "CAPTION") return []; // Only for screen readers. The picture has the title already.
  const style = getComputedStyle(element), { fontSize: size, fontWeight: weight, fontFamily: family } = style;
  const name = element.getAttribute("data-texture") as Texture | null, texture = name ? { name, color: style.getPropertyValue("--background").trim() } : undefined;
  if (element instanceof SVGGraphicsElement) {
    const { a, b, c, d, e, f } = element.getScreenCTM()!, matrix = [a, b, c, d, e - x, f - y].map(v => v / scale) as Matrix;
    if (element instanceof SVGTextElement) {
      const mark = { matrix: moved(matrix, number(element, "x"), number(element, "y")), text: element.textContent!, color: style.fill, size, weight, family, anchor: style.textAnchor as "start" };
      return style.stroke === "none" ? [mark] : [{ ...mark, color: style.stroke, halo: parseFloat(style.strokeWidth) }, mark];
    }
    const path = outline(element);
    return path ? [{ matrix, path, ...(texture ? { fill: "none", texture } : { fill: style.fill }), stroke: style.stroke, width: parseFloat(style.strokeWidth), dash: style.strokeDasharray.replaceAll("px", "") }] : [];
  }
  const marks: Mark[] = [], box = element.getBoundingClientRect(), at = (left: number, top: number): Matrix => [1, 0, 0, 1, (left - x) / scale, (top - y) / scale];
  if ((!element.childNodes.length || element.matches("[data-decoration]")) && readColor(style.backgroundColor)?.alpha !== 0) {
    const fill: Mark = { matrix: at(box.left, box.top), path: `M0 0H${box.width / scale}V${box.height / scale}H0Z`, fill: style.backgroundColor, stroke: "none", width: 0, dash: "none" };
    marks.push(fill);
    if (texture && style.backgroundImage !== "none") marks.push({ ...fill, fill: "none", texture });
  }
  if (element.matches("th, td") && parseFloat(style.borderBottomWidth))
    marks.push({ matrix: at(box.left, box.bottom), path: `M0 0H${box.width / scale}`, fill: "none", stroke: style.borderBottomColor, width: parseFloat(style.borderBottomWidth), dash: "none" });
  for (const node of element.childNodes) if (node instanceof Text) for (const line of lines(node, `${weight} ${size} ${family}`, scale))
    // Digits can change width in a picture, so a column of numbers is placed by the edge it lines up on.
    marks.push({ matrix: at(style.textAlign === "end" ? line.right : line.x, line.y), text: line.text, color: style.color, size, weight, family, anchor: style.textAlign === "end" ? "end" : "start" });
  return marks;
}

const number = (e: Element, name: string) => Number(e.getAttribute(name) ?? 0);
const moved = ([a, b, c, d, e, f]: Matrix, x: number, y: number): Matrix => [a, b, c, d, a * x + c * y + e, b * x + d * y + f];
function outline(e: Element) {
  const n = (name: string) => number(e, name);
  if (e.tagName === "path") return e.getAttribute("d")!;
  if (e.tagName === "line") return `M${n("x1")} ${n("y1")}L${n("x2")} ${n("y2")}`;
  if (e.tagName === "circle") return `M${n("cx") - n("r")} ${n("cy")}a${n("r")} ${n("r")} 0 1 0 ${2 * n("r")} 0a${n("r")} ${n("r")} 0 1 0 ${-2 * n("r")} 0Z`;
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

const texturesIn = (marks: Mark[]) => new Map(marks.flatMap(m => "texture" in m && m.texture ? [[m.texture.name, m.texture.color] as const] : []));

export function toSvg({ width, height, background, title, words, marks }: Picture): Blob {
  const picture = svg("svg", { width, height, viewBox: `0 0 ${width} ${height}`, role: "img" },
    svg("title", {}, title), svg("desc", {}, words), svg("defs", {}, ...[...texturesIn(marks)].map(([name, color]) => pattern(name, name, color))), svg("rect", { width, height, fill: background }),
    ...marks.map(m => {
      const transform = `matrix(${m.matrix.map(v => +v.toFixed(3)).join(" ")})`;
      return "text" in m ? svg("text", { transform, ...(m.halo ? { fill: "none", stroke: m.color, "stroke-width": m.halo, "stroke-linejoin": "round" } : { fill: m.color }), "font-size": m.size, "font-weight": m.weight, "font-family": m.family, "text-anchor": m.anchor }, m.text)
        : svg("path", { transform, d: m.path, fill: m.texture ? `url(#${m.texture.name})` : m.fill, stroke: m.stroke, "stroke-width": m.width, "stroke-dasharray": m.dash, "stroke-linejoin": "round" });
    }));
  // XML doesn't allow these control characters, and a file with one won't open.
  return new Blob([new XMLSerializer().serializeToString(picture).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "")], { type: "image/svg+xml" });
}

export function toPng({ width, height, background, marks }: Picture): Promise<Blob> {
  const canvas = document.createElement("canvas"), sharp = 2;
  canvas.width = width * sharp; canvas.height = height * sharp;
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = background;
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.lineJoin = "round";
  const tiles = new Map([...texturesIn(marks)].map(([name, color]) => {
    const tile = document.createElement("canvas"), small = tile.getContext("2d")!;
    tile.width = tile.height = TILE * sharp;
    small.scale(sharp, sharp); small.strokeStyle = color; small.lineWidth = THICK; small.stroke(new Path2D(drawTexture(name)));
    const made = pen.createPattern(tile, "repeat")!;
    made.setTransform(new DOMMatrix().scale(1 / sharp));
    return [name, made];
  }));
  for (const m of marks) {
    pen.setTransform(...m.matrix.map(v => v * sharp) as Matrix);
    if ("text" in m) {
      pen.font = `${m.weight} ${m.size} ${m.family}`; pen.fillStyle = m.color; pen.textAlign = m.anchor === "middle" ? "center" : m.anchor;
      if (m.halo) { pen.strokeStyle = m.color; pen.lineWidth = m.halo; pen.setLineDash([]); pen.strokeText(m.text, 0, 0); } else pen.fillText(m.text, 0, 0);
      continue;
    }
    const path = new Path2D(m.path);
    if (m.fill !== "none") { pen.fillStyle = m.fill; pen.fill(path); }
    if (m.texture) { pen.fillStyle = tiles.get(m.texture.name)!; pen.fill(path); }
    if (m.stroke !== "none") { pen.strokeStyle = m.stroke; pen.lineWidth = m.width; pen.setLineDash(m.dash === "none" ? [] : m.dash.split(/[\s,]+/).map(Number)); pen.stroke(path); }
  }
  return new Promise((done, failed) => canvas.toBlob(blob => blob ? done(blob) : failed(new Error("The picture couldn't be made.")), "image/png"));
}
