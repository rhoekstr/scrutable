// Makes a GIF that plays once and stops on the finished chart. A GIF holds up to 256 colors, which is plenty for a chart.

/** Every frame is this many hundredths of a second. */
export type Frames = { width: number; height: number; delay: number; /** What it shows, for programs that read a file's notes. */ words: string; frames: AsyncIterable<Uint8ClampedArray> | Iterable<Uint8ClampedArray>; /** The finished picture, which has every color. */ last: Uint8ClampedArray };

const CLEAR = 256, END = 257, FULL = 4096;

export async function toGif({ width, height, delay, words, frames, last }: Frames): Promise<Blob> {
  const { table, match } = palette(last), two = (n: number) => [n & 255, n >> 8];
  const parts: BlobPart[] = [new TextEncoder().encode("GIF89a"), Uint8Array.from([...two(width), ...two(height), 0xf7, 0, 0]), table, Uint8Array.from([0x21, 0xfe]), blocks(new TextEncoder().encode(words))];
  let before: Uint8Array<ArrayBuffer> | undefined;
  for await (const pixels of frames) {
    const now = match(pixels), { left, top, right, bottom } = before ? changed(before, now, width, height) : { left: 0, top: 0, right: width, bottom: height };
    before = now;
    const wide = right - left, inside = new Uint8Array(wide * (bottom - top));
    for (let y = top; y < bottom; y++) inside.set(now.subarray(y * width + left, y * width + right), (y - top) * wide);
    // Only the part that changed is sent, and it's drawn over the frame before it.
    parts.push(Uint8Array.from([0x21, 0xf9, 4, 4, ...two(delay), 0, 0, 0x2c, ...two(left), ...two(top), ...two(wide), ...two(bottom - top), 0, 8]), blocks(squeeze(inside)));
  }
  return new Blob([...parts, Uint8Array.of(0x3b)], { type: "image/gif" });
}

/** The box around everything that's different. A frame can't be empty, so it's at least one pixel. */
function changed(a: Uint8Array, b: Uint8Array, width: number, height: number) {
  let left = width, right = 0, top = height, bottom = 0;
  for (let y = 0, at = 0; y < height; y++) for (let x = 0; x < width; x++, at++) if (a[at] !== b[at]) {
    if (x < left) left = x; if (x >= right) right = x + 1; if (y < top) top = y; bottom = y + 1;
  }
  return right ? { left, top, right, bottom } : { left: 0, top: 0, right: 1, bottom: 1 };
}

/** The 256 most common kinds of color, each as the exact color that's used most. The soft edges of letters use the closest one. */
function palette(pixels: Uint8ClampedArray) {
  const exact = new Map<number, number>(), kinds = new Map<number, { count: number; most: number; color: number }>();
  const kindOf = (color: number) => (color >> 19 & 31) << 10 | (color >> 11 & 31) << 5 | color >> 3 & 31;
  for (let i = 0; i < pixels.length; i += 4) { const color = pixels[i]! << 16 | pixels[i + 1]! << 8 | pixels[i + 2]!; exact.set(color, (exact.get(color) ?? 0) + 1); }
  for (const [color, count] of exact) {
    const kind = kinds.get(kindOf(color)) ?? { count: 0, most: 0, color };
    kind.count += count;
    if (count > kind.most) { kind.most = count; kind.color = color; }
    kinds.set(kindOf(color), kind);
  }
  const colors = [...kinds.values()].sort((a, b) => b.count - a.count).slice(0, 256).map(k => k.color), table = new Uint8Array(768), known = new Int16Array(1 << 15).fill(-1);
  colors.forEach((color, i) => { table.set([color >> 16, color >> 8 & 255, color & 255], i * 3); known[kindOf(color)] = i; });
  const closest = (color: number) => {
    let best = 0, least = Infinity;
    colors.forEach((c, i) => { const far = ((c >> 16) - (color >> 16)) ** 2 + ((c >> 8 & 255) - (color >> 8 & 255)) ** 2 + ((c & 255) - (color & 255)) ** 2; if (far < least) { least = far; best = i; } });
    return best;
  };
  const match = (pixels: Uint8ClampedArray) => {
    const out = new Uint8Array(pixels.length / 4);
    for (let i = 0, at = 0; at < out.length; i += 4, at++) {
      const color = pixels[i]! << 16 | pixels[i + 1]! << 8 | pixels[i + 2]!, kind = kindOf(color);
      out[at] = known[kind]! < 0 ? known[kind] = closest(color) : known[kind]!;
    }
    return out;
  };
  return { table, match };
}

/** LZW, the way GIF files are packed: runs of pixels seen before become one code. */
function squeeze(pixels: Uint8Array): Uint8Array<ArrayBuffer> {
  const out: number[] = [], next = new Uint16Array(FULL << 8);
  let held = 0, bits = 0, size = 9, made = END + 1;
  const write = (code: number) => { held |= code << bits; bits += size; while (bits >= 8) { out.push(held & 255); held >>>= 8; bits -= 8; } };
  write(CLEAR);
  let run = pixels[0]!;
  for (let i = 1; i < pixels.length; i++) {
    const pixel = pixels[i]!, at = run << 8 | pixel, longer = next[at]!;
    if (longer) { run = longer; continue; }
    write(run);
    if (made < FULL) { next[at] = made; if (made++ === 1 << size && size < 12) size++; }
    else { write(CLEAR); next.fill(0); size = 9; made = END + 1; }
    run = pixel;
  }
  write(run); write(END);
  if (bits) out.push(held & 255);
  return Uint8Array.from(out);
}

/** GIF data comes in pieces of up to 255 bytes, each with its length in front, and an empty one last. */
function blocks(data: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(data.length + Math.ceil(data.length / 255) + 1);
  for (let from = 0, at = 0; from < data.length; from += 255) { const piece = data.subarray(from, from + 255); out[at] = piece.length; out.set(piece, at + 1); at += piece.length + 1; }
  return out;
}
