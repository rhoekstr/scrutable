// The 508 checker. It fixes what it can, measures what is really on the page, and says how close it is to what is needed.
import { quiet, remOf } from "../draw/dom.ts";
import { GROW, lasts, settle } from "../draw/motion.ts";
import { contrast, nudge, writeHex } from "../look/color.ts";
import { SHAPE, type Fix } from "../look/theme.ts";
import { isHair, isShown, lettersOf, measurer, parentOf, readColor, shapePaints, textPaints, type Measured, type Paint, type Property } from "./measure.ts";

export type Result = {
  /** "fixed" means Scrutable changed something, and it passes now. "included" means the words are there, and not that they're good. "unknown" means it couldn't tell. */
  result: "passed" | "fixed" | "failed" | "included" | "unknown";
  rule: string;
  /** The WCAG 2.2 success criterion, or the part of Section 508. */
  standard: string;
  /** True when Section 508 requires it. The others were added to WCAG later, and are good practice. */
  in508: boolean;
  detail: string;
  /** For a rule with a number: how close it came. */
  measure?: Measure;
};
export type Measure = {
  value: number;
  /** What it needs. The value has to be at least this much, or no more than this with `isMost`. */
  target: number;
  isMost?: boolean;
  /** Both in words, such as "5.21 to 1" and "needs 4.5". */
  said: string; needs: string;
};

const STANDARDS = {
  "Accent color": "1.4.11 Non-text contrast",
  "Palette colors": "1.4.11 Non-text contrast",
  "Category colors": "1.4.11 Non-text contrast",
  "Text contrast": "1.4.3 Contrast (minimum)",
  "Shape contrast": "1.4.11 Non-text contrast",
  "More than color": "1.4.1 Use of color",
  "Nothing unreadable": "1.1.1 Non-text content",
  "In words and as a table": "1.1.1 Non-text content",
  "Control names": "4.1.2 Name, role, value",
  "Names match the words shown": "2.5.3 Label in name",
  "Target size": "2.5.8 Target size (minimum)",
  "Keyboard reach": "2.1.1 Keyboard",
  "Keyboard order": "2.4.3 Focus order",
  "Reading order": "1.3.2 Meaningful sequence",
  "Focus can be seen": "2.4.7 Focus visible",
  "Focus isn't lost": "2.4.3 Focus order",
  "Heading order": "1.3.1 Info and relationships",
  "Labels that point somewhere": "1.3.1 Info and relationships",
  "Language": "3.1.2 Language of parts",
  "Announcements": "4.1.3 Status messages",
  "Nothing keeps moving": "2.2.2 Pause, stop, hide",
  "Zoom": "1.4.10 Reflow",
  "Room for wider text": "1.4.12 Text spacing",
  "Larger text": "1.4.4 Resize text",
  "Charts are showing": "Section 508, E205",
} as const;
export type Rule = keyof typeof STANDARDS;

/** WCAG added these after 2.0, the version Section 508 uses. */
const LATER = ["1.4.10", "1.4.11", "1.4.12", "2.5.3", "2.5.8", "4.1.3"];

/** A window this wide is what zoom is measured against, in pixels. At 400%, it has 320 left. */
const WINDOW = 1280;
/** How far it tries to zoom, as a share of that window's width: the one that's needed first, one past it, and then back to where it fits. */
const ZOOM = 4, FARTHER = 5, BACK = [3, 2, 1.5];
/** What to try: less room, larger text, or more space between letters. */
type Squeeze = { width?: number; text?: number; isSpaced?: boolean };

/** The smallest a control can be, in pixels. A page drawn at another size can round 24 down by a hair. */
const LEAST = 23.99;

export class Checker {
  private root: ShadowRoot;
  /** Everything Scrutable changed to meet the standard, for as long as the dashboard is on the page. */
  private record: Fix[] = [];
  private undo: { item: Element; back(): void }[] = [];
  private redraw: () => void;
  /** `redraw` draws the charts again to fit a new size. */
  constructor(root: ShadowRoot, redraw: () => void) { this.root = root; this.redraw = redraw; }

  note(fix: Fix) { if (!this.record.some(f => f.rule === fix.rule && f.detail === fix.detail && f.view === fix.view)) this.record.push(fix); }

  /** Fixes contrast and small targets. It's safe to run after every change. */
  repair() {
    this.undo = this.undo.filter(u => u.item.isConnected);
    // Cells are all built alike, so the first rows of a long table stand for the rest.
    const all = this.shown(this.root, "*:not(tbody tr:nth-child(n + 4) *)"), measure = measurer();
    const fix = (rule: Rule, item: Element, detail: string, property: Property | "borderColor" | "minWidth" | "minHeight", value: string) => {
      const { style } = item as HTMLElement, before = style[property];
      style[property] = value;
      this.undo.push({ item, back() { style[property] = before; } });
      this.note({ rule, detail, view: item.closest("[data-view]") ?? undefined });
    };
    const recolor = (rule: Rule, groups: Paint[][]) => {
      for (const group of groups) {
        const best = strongest(group.map(measure));
        if (passes(best) || best.ratio === undefined || !best.solid) continue;
        const better = nudge(writeHex(best.seen), writeHex(best.behind), best.least);
        fix(rule, best.item, `${describe(best.item)} was ${ratio(best.ratio)}, and became ${better}`, best.property === "borderTopColor" ? "borderColor" : best.property, better);
      }
    };
    recolor("Text contrast", textPaints(all));
    recolor("Shape contrast", shapePaints(all));
    for (const control of all.filter(e => isControl(e) && !isPlace(e)) as HTMLElement[]) {
      const { width, height } = control.getBoundingClientRect(), detail = `${describe(control)} was ${Math.round(width)} by ${Math.round(height)} pixels, and is at least 24 by 24 now`;
      // A page can draw everything smaller. At half size, it takes 48 pixels here to be 24 on the screen.
      const enough = (size: number, before: number) => `${Math.ceil(24 * (size && before ? before / size : 1))}px`;
      if (width < LEAST) fix("Target size", control, detail, "minWidth", enough(width, control.offsetWidth));
      if (height < LEAST) fix("Target size", control, detail, "minHeight", enough(height, control.offsetHeight));
    }
  }
  /** Takes the fixes back, for when every color is about to change. The record stays. */
  reset() { for (const { back } of this.undo.splice(0).reverse()) back(); }

  /** Measures everything again, for one chart or the whole dashboard. */
  inspect(view?: Element): Result[] {
    const moving = this.root.getAnimations().map(a => ({ time: lasts(a), item: (a.effect as KeyframeEffect | null)?.target }));
    settle(this.root); // What's still on its way is measured where it's going.
    // Focus opens tooltips, so it's tried before anything is measured.
    const { stuck, faded, tested, walked } = this.tryFocus(this.shown(view ?? this.root).filter(isControl));
    const { root } = this, scope = view ?? root, results: Result[] = [], measure = measurer();
    const all = this.shown(scope), controls = all.filter(isControl), charts = view ? [view] : all.filter(e => e.matches("[data-view]"));
    const add = (result: Result["result"], rule: Rule, detail: string, measure?: Measure) => {
      const standard = STANDARDS[rule];
      results.push({ result, rule, standard, in508: !LATER.some(n => standard.startsWith(`${n} `)), detail, ...(measure && { measure }) });
    };
    // A page can hide the charts and keep their room, and then nobody sees them either.
    const seen = view ?? root.firstElementChild!;
    if (!isShown(seen) || !seen.checkVisibility({ visibilityProperty: true })) {
      add("unknown", "Charts are showing", "The charts are hidden, so nothing could be checked. Show them, then check again.");
      return results;
    }
    const report = (rule: Rule, bad: string[], good: string, measure?: Measure, usual: "passed" | "included" = "passed") => {
      const fixed = this.record.filter(f => f.rule === rule && (!view || !f.view || f.view === view)).map(f => f.detail);
      if (bad.length) add("failed", rule, some(bad), measure); else add(fixed.length ? "fixed" : usual, rule, fixed.length ? some(fixed) : good, measure);
    };
    const weigh = (groups: Paint[][]) => groups.map(g => strongest(g.map(measure))), faint = (all: Measured[]) => all.filter(m => !passes(m)).map(m => m.ratio === undefined ? `The color of ${describe(m.item)} can't be read` : `${describe(m.item)} is ${ratio(m.ratio)}, and needs ${m.least}`);
    /** The one that comes closest to failing. One that can't be read has no number, and it's why the rule failed. */
    const closest = (all: Measured[]): Measure | undefined => {
      const worst = all.length && all.every(m => m.ratio !== undefined) ? all.reduce((a, b) => b.ratio! / b.least < a.ratio! / a.least ? b : a) : undefined;
      return worst && { value: worst.ratio!, target: worst.least, said: ratio(worst.ratio!), needs: `needs ${worst.least}` };
    };
    const share = (value: number, target: number): Measure | undefined => target ? { value, target, said: `${value} of ${target}`, needs: "needs all" } : undefined;

    // What people see.
    const words = weigh(textPaints(all)), shapes = weigh(shapePaints(all));
    for (const rule of ["Accent color", "Palette colors", "Category colors"] as const) if (this.record.some(f => f.rule === rule)) report(rule, [], "");
    report("Text contrast", faint(words), `${words.length} pieces of text pass.`, closest(words));
    const pale = faint(shapes), hairs = pale.length ? 0 : shapePaints(all).filter(g => g.some(isHair) && !g.some(p => !isHair(p) && passes(measure(p)))).length;
    if (hairs) add("unknown", "Shape contrast", `${count(hairs, "shape")} ${hairs === 1 ? "has a border" : "have borders"} under half a pixel wide, which can look paler than ${hairs === 1 ? "its" : "their"} color. Borders are wider when the chart is larger, or shows fewer places.`);
    else report("Shape contrast", pale, `${shapes.length} shapes and borders pass.`, closest(shapes));
    const alike = charts.flatMap(sameLines), colorful = charts.filter(manyFills);
    if (!alike.length && colorful.length) add("unknown", "More than color", `${some(colorful.map(describe))} Shapes there differ in color and not in pattern, and it can't tell whether labels set them apart. Turning patterns on settles this for most charts. For the rest, look at them yourself.`);
    else report("More than color", alike, "Lines and shapes with their own colors have their own patterns too.");
    report("Nothing unreadable", all.filter(e => e.matches("canvas, img, video, object, embed, iframe, foreignObject, image")).map(e => `${describe(e)} can't be checked`), "Everything is drawn with real text and shapes.");
    const wordless = charts.flatMap(c => this.missingWords(c));
    const closed = !view && this.shown(root, "[data-closed]").length ? " Charts in closed cards aren't checked. Open a card, then choose Check 508 in each chart's menu." : "";
    if (!charts.length && closed) add("unknown", "In words and as a table", `No charts are showing.${closed}`);
    else report("In words and as a table", charts.length ? wordless : ["There are no charts"], `${count(charts.length, "chart")} with a name, a summary and a table with headers.${closed}`, share(charts.length - wordless.length, charts.length), "included");

    // What people use.
    const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    const nameless = controls.filter(c => !this.nameOf(c)).map(describe);
    report("Control names", nameless, `${count(controls.length, "control")} with a name.`, share(controls.length - nameless.length, controls.length), "included");
    // A long name can be cut short with "…". What's left of it still counts.
    report("Names match the words shown", controls.filter(c => c.matches("button, a, summary, [role=button]") && !c.textContent!.split("…").every(part => plain(this.nameOf(c)).includes(plain(part)))).map(describe), "What's written on a control is also in its name.");
    const sized = controls.filter(c => !isPlace(c)).map(c => { const { width, height } = c.getBoundingClientRect(); return { c, size: Math.min(width, height) }; }), least = Math.min(...sized.map(s => s.size));
    report("Target size", sized.filter(s => s.size < LEAST).map(s => describe(s.c)), `Every control is at least 24 by 24 pixels${walked.size ? ", apart from places on a map" : ""}.`, sized.length ? { value: least, target: 24, said: `${Math.floor(least + 24 - LEAST)} pixels`, needs: "needs 24" } : undefined);
    const looksClickable = all.filter(e => {
      if (isControl(e) || walked.has(e.closest("[role=button]")!) || e.closest("button, a, summary, label, select, [role=button][tabindex='0']")) return false;
      const twin = e.closest("[data-twin]")?.getAttribute("data-twin"); // The id of a button that does the same thing. It has to be showing, and turned on.
      if (twin && controls.some(c => c.id === twin && c.matches(":enabled"))) return false;
      const role = e.getAttribute("role") ?? "";
      return e.hasAttribute("onclick") || /^(button|link|menuitem|checkbox|tab|switch)$/.test(role) || getComputedStyle(e).cursor === "pointer";
    });
    const used = new Set([...controls, ...walked]).size;
    report("Keyboard reach", [...looksClickable.map(e => `${describe(e)} looks clickable, but the keyboard can't reach it`), ...stuck.map(e => `${describe(e)} can't take focus`)], `${count(used, "control")} took focus.`, share(used - stuck.length, used + looksClickable.length));
    const inRows = new Map<Element | null, Element[]>();
    for (const c of controls) if (!c.closest("svg")) inRows.set(c.parentElement, [...inRows.get(c.parentElement) ?? [], c]);
    report("Keyboard order", [...controls.filter(c => c.tabIndex > 0).map(describe), ...[...inRows.values()].flatMap(outOfOrder)], "Focus moves in the order that controls are shown.");
    report("Reading order", all.filter(e => { const { order, flexDirection } = getComputedStyle(e); return order !== "0" || flexDirection.endsWith("reverse"); }).map(describe).concat(outOfOrder(charts), charts.flatMap(c => outOfOrder(all.filter(e => e.parentElement === c)))), "Charts, and the parts of each one, are read in the order they're shown.");
    if (tested) report("Focus can be seen", faded.map(describe), `${count(tested, "control")} showed a clear outline.`);
    else add("unknown", "Focus can be seen", "This browser can't test it.");
    report("Focus isn't lost", [], "It hasn't been lost since the charts were loaded.");

    // How it's put together.
    const headings = all.filter(e => /^H[1-6]$/.test(e.tagName)), levels = headings.map(h => Number(h.tagName[1]));
    report("Heading order", headings.filter((_, i) => i && levels[i]! > levels[i - 1]! + 1).map(describe), `${count(headings.length, "heading")}, with no level skipped.`);
    report("Labels that point somewhere", this.brokenLabels(all), "Every label points to something real.");
    report("Language", (scope instanceof Element ? scope : root.firstElementChild!).closest("[lang]") ? [] : ["The language isn't set"], "The charts say what language they're in.");
    const isStill = !!root.querySelector("[data-still]"), here = moving.filter(m => all.includes(m.item as HTMLElement)), longest = Math.max(isStill ? 0 : GROW, ...here.map(m => m.time));
    report("Nothing keeps moving", here.filter(m => m.time > 1000).map(m => describe(m.item!)), isStill ? "Nothing moves." : "Charts move for less than a second when they load or change, and then stop.", { value: longest, target: 1000, isMost: true, said: longest < Infinity ? `${longest / 1000} s` : "It never stops", needs: "1 s at most" });
    if (!view) {
      const places = root.querySelectorAll("[role=status], [aria-live]").length;
      report("Announcements", places === 1 ? [] : [`There are ${places} places for announcements, and there should be 1`], "Changes are announced from one place.");
      // Twice the text in less room than this is more than 400% zoom, which the next check covers.
      const hasRoom = (root.host as HTMLElement).clientWidth >= 40 * remOf();
      const least = WINDOW / ZOOM, half = Math.max(least, Math.floor((root.host as HTMLElement).clientWidth / 2));
      const { zoomed, doubled, narrow, spaced, reach } = this.squeeze(attempt => {
        const at = (zoom: number) => attempt({ width: WINDOW / zoom }), fits = (zoom: number) => !at(zoom).length, narrow = at(ZOOM);
        return {
          // In a small window, 200% is that same width.
          narrow, zoomed: half > least ? attempt({ width: half }) : narrow, doubled: hasRoom ? attempt({ text: 2 }) : [], spaced: attempt({ isSpaced: true }),
          // Each width takes a while to draw, so it stops at the first one that says how far the charts zoom.
          reach: !narrow.length ? fits(FARTHER) ? FARTHER : ZOOM : BACK.find(fits) ?? 1,
        };
      });
      report("Larger text", [...new Set([...zoomed, ...doubled])], `Zoomed to 200%${hasRoom ? ", and with only the text at twice the size" : ""}, nothing is cut off.`);
      report("Zoom", narrow, `Zoomed to 400%, which leaves a ${WINDOW.toLocaleString("en-US")}-pixel window with 320, nothing needs sideways scrolling.`, { value: reach, target: ZOOM, said: `${reach * 100}%${reach === FARTHER ? " or more" : ""}`, needs: "needs 400%" });
      report("Room for wider text", spaced, "With wider spacing, no text is cut off.");
    }
    return results;
  }

  /** What's showing. A closed table is skipped without looking at every cell. */
  private shown(scope: ParentNode, which = "*") { return [...scope.querySelectorAll<HTMLElement>(`${which}:not(.scroll[hidden] *, option)`)].filter(isShown); }

  /** Moves focus through every control and back, all at once, so it shouldn't be seen. Not tested with a screen reader. */
  private tryFocus(controls: HTMLElement[]) {
    let before = document.activeElement as HTMLElement | null;
    while (before?.shadowRoot?.activeElement) before = before.shadowRoot.activeElement as HTMLElement; // It may be in another dashboard.
    const stuck: Element[] = [], faded: Element[] = [], walked = new Set<Element>();
    let tested = 0;
    quiet.isOn = true;
    for (const control of controls) {
      control.focus({ preventScroll: true, focusVisible: true } as FocusOptions);
      if (this.root.activeElement !== control) { if (!(control as HTMLButtonElement).disabled) stuck.push(control); continue; }
      // A map has one place in the Tab order, and keys go from it to the others. This presses one of them until it's back at the start.
      const map = control.closest("[data-walk]");
      quiet.isWalking = true;
      for (let at: Element | null = control; map && at && !walked.has(at);) { walked.add(at); at.dispatchEvent(new KeyboardEvent("keydown", { key: "PageDown", bubbles: true, cancelable: true })); at = this.root.activeElement; }
      quiet.isWalking = false;
      if (!control.matches(":focus-visible")) continue;
      tested++;
      const { outlineStyle, outlineWidth, outlineColor } = getComputedStyle(control), drawn = control.closest("svg")?.querySelector(".focus"), around = measurer()({ item: parentOf(control)!, property: "color", least: SHAPE }).behind; // A shape's ring is drawn beside it.
      if (drawn && isShown(drawn)) { if (contrast(readColor(getComputedStyle(drawn).stroke)!.rgb, around) < SHAPE) faded.push(control); continue; }
      const ring = readColor(outlineColor);
      if (outlineStyle === "none" || parseFloat(outlineWidth) < 1 || ring && contrast(ring.rgb, around) < SHAPE) faded.push(control);
    }
    quiet.isOn = false;
    (this.root.activeElement as HTMLElement | null)?.blur();
    before?.focus({ preventScroll: true });
    return { stuck, faded, tested, walked };
  }

  /** Tries less room or more text for an instant, looks for anything cut off, and puts it back once at the end. */
  private squeeze<T>(tryAll: (attempt: (how: Squeeze) => string[]) => T): T {
    const { root } = this, host = root.host as HTMLElement, sheets = [...root.adoptedStyleSheets], extra = new CSSStyleSheet(), larger = new CSSStyleSheet(), before = [...document.adoptedStyleSheets];
    const rem = remOf();
    // A new size can move the page and anything else that scrolls.
    const scrolled = [...root.querySelectorAll("*:not(.scroll *, option)")];
    for (let e: Element | null = host; e; e = parentOf(e)) scrolled.push(e);
    const places = scrolled.filter(e => e.scrollLeft || e.scrollTop).map(e => ({ e, left: e.scrollLeft, top: e.scrollTop }));
    root.adoptedStyleSheets = [...sheets, extra];
    document.adoptedStyleSheets = [...before, larger];
    try {
      return tryAll(({ width, text, isSpaced }) => {
        // Tables are meant to scroll, so they don't count. Hiding them saves laying out every cell.
        extra.replaceSync(".scroll > * { display: none !important; }" + (width ? `:host { width: ${width}px !important; min-width: 0 !important; max-width: none !important; }`
          : isSpaced ? "* { letter-spacing: .12em !important; word-spacing: .16em !important; line-height: 1.5 !important; }" : ""));
        larger.replaceSync(`* { overflow-anchor: none !important; }${text ? ` html { font-size: ${text * rem}px !important; }` : ""}`); // The browser would scroll to follow every size.
        this.redraw();
        const wide = host.scrollWidth - host.clientWidth, edge = host.getBoundingClientRect().right;
        const cut = this.shown(root).filter(e => {
          if (e.getBoundingClientRect().right > edge + 1) return true;
          const holdsText = e.matches("button, summary, p, h1, h2, h3, h4, h5, h6, .label, .amount") && getComputedStyle(e).display !== "inline";
          return holdsText && e.scrollWidth > e.clientWidth + 1;
        });
        return [...(wide > 1 ? [`It's ${wide} pixels too wide`] : []), ...cut.map(e => `${describe(e)} doesn't fit`), ...this.crowded()];
      });
    } finally {
      root.adoptedStyleSheets = sheets; document.adoptedStyleSheets = before;
      this.redraw(); this.repair();
      for (const { e, left, top } of places) e.scrollTo({ left, top, behavior: "instant" });
    }
  }

  /** Words in a picture that leave their chart, or cover each other. */
  private crowded(): string[] {
    return this.shown(this.root, "[data-view]").flatMap(chart => {
      const card = chart.getBoundingClientRect(), words = this.shown(chart, "svg text:not(:empty)").map(e => ({ e, box: lettersOf(e as Element as SVGTextElement) }));
      return words.flatMap(({ e, box }, i) => [
        ...(box.left < card.left - 1 || box.right > card.right + 1 ? [`${describe(e)} leaves its chart`] : []),
        // A line of text is taller than its letters, so a little overlap is only space.
        ...words.slice(i + 1).filter(({ box: b }) => Math.min(box.right, b.right) - Math.max(box.left, b.left) > 1 && Math.min(box.bottom, b.bottom) - Math.max(box.top, b.top) > box.height / 3).map(w => `${describe(e)} covers ${describe(w.e)}`),
      ]);
    });
  }

  private missingWords(chart: Element) {
    const own = (e: Element) => e.closest("[data-view]") === chart, tables = [...chart.querySelectorAll("table")].filter(own), rows = tables.flatMap(t => [...t.tBodies].flatMap(b => [...b.rows])).filter(r => !r.matches("[data-aside]")); // A chart can have others in a row that opens.
    const lacks = [
      !this.nameOf(chart) && "a name",
      ![...chart.querySelectorAll("[data-summary]")].some(s => s.textContent!.trim()) && "a summary",
      !rows.length && !chart.querySelector("[data-summary=empty]") && "a table",
      tables.some(t => !t.caption?.textContent?.trim()) && "a table caption",
      tables.some(t => [...t.querySelectorAll("thead th")].some(h => h.getAttribute("scope") !== "col")) && "column headers",
      rows.some(r => r.cells[0]?.getAttribute("scope") !== "row") && "row headers",
    ].filter(Boolean);
    return lacks.length ? [`${describe(chart)} needs ${lacks.join(", ")}`] : [];
  }

  private brokenLabels(all: Element[]) {
    const ids = [...this.root.querySelectorAll("[id]")].map(e => e.id), bad = ids.filter((id, i) => ids.indexOf(id) !== i).map(id => `"${id}" is used twice`);
    for (const e of all) for (const name of ["aria-labelledby", "aria-describedby", "aria-controls"])
      for (const id of (e.getAttribute(name) ?? "").split(/\s+/)) if (id && !ids.includes(id)) bad.push(`"${id}" doesn't exist`);
    return bad;
  }

  private nameOf(e: Element): string {
    const by = e.getAttribute("aria-labelledby");
    if (by) return by.split(/\s+/).map(id => this.root.getElementById(id)?.textContent ?? "").join(" ").trim();
    // A browser looks through the whole page for a button's labels. Scrutable's buttons have their own words.
    const labels = "labels" in e && !e.matches("button") ? [...(e as HTMLSelectElement).labels ?? []].map(l => l.textContent).join(" ") : "";
    return (e.getAttribute("aria-label") ?? "").trim() || labels.trim() || (e.matches("button, a, summary") ? e.textContent!.trim() : "");
  }
}

const isControl = (e: Element) => e.matches("a[href], button, select, input, textarea, summary, [tabindex]:not([tabindex='-1'])");
/** A place on a map is only as large as it is there. Page Up, Page Down and typing its name reach it at any size. */
const isPlace = (e: Element) => !!e.closest("[data-walk]");
const passes = ({ ratio, least }: Measured) => ratio !== undefined && ratio >= least;
const strongest = (all: Measured[]) => all.reduce((a, b) => (b.ratio ?? 0) > (a.ratio ?? 0) ? b : a);
/** Rounded down, so a near miss never reads like a pass. */
const ratio = (value: number) => `${(Math.floor(value * 100) / 100).toFixed(2)} to 1`;
const count = (n: number, thing: string) => `${n} ${thing}${n === 1 ? "" : "s"}`;
const some = (items: string[]) => `${items.slice(0, 5).join(". ")}${items.length > 5 ? `. And ${items.length - 5} more` : ""}.`;
const describe = (e: Element) => {
  const all = (e.getAttribute("aria-label") ?? (e.querySelector(":scope > .head .name") ?? e).textContent ?? "").trim().replace(/\s+/g, " ");
  // A chart's own name is enough. Anything smaller needs its tag, to be found, and only its first few words.
  const words = e.matches(".view") || all.length <= 40 ? all : `${all.slice(0, 40).replace(/\s\S*$/, "")}…`;
  return e.matches(".view") && words ? `"${words}"` : `<${e.tagName.toLowerCase()}>${words ? ` "${words}"` : ""}`;
};

/** Lines in one chart that differ only by color. A small chart is a chart of its own, beside the name it's about. */
function sameLines(chart: Element) {
  const all = new Map<Element, Map<string, string>>(), bad: string[] = [];
  for (const line of chart.querySelectorAll("path:not(.icon *, .texture, [data-decoration])")) {
    const { stroke, strokeDasharray, fill } = getComputedStyle(line);
    if (stroke === "none" || /z\s*$/i.test(line.getAttribute("d") ?? "") || fill !== "none" && readColor(fill)?.alpha !== 0) continue; // A filled shape isn't a line, and neither is one that closes.
    // Marks inside a line are drawn over it, right after it.
    const next = line.nextElementSibling, look = `${strokeDasharray}, ${next?.matches(".inlay") ? getComputedStyle(next).strokeDasharray : "solid"}`;
    const own = line.closest(".cell") ?? chart, seen = all.get(own) ?? new Map<string, string>();
    if (seen.has(look) && seen.get(look) !== stroke) bad.push(`${describe(chart)} has two lines that differ only by color`);
    seen.set(look, stroke); all.set(own, seen);
  }
  return bad;
}
/** What people see before the thing it comes after: higher up, or to the left in the same row. */
function outOfOrder(all: Element[]) {
  // A menu or a tooltip lies over the page, so it has no place in the order.
  const boxes = all.filter(e => !["absolute", "fixed"].includes(getComputedStyle(e).position)).map(e => ({ e, box: e.getBoundingClientRect() }));
  return boxes.slice(1).flatMap(({ e, box }, i) => {
    const { box: before } = boxes[i]!, isLevel = box.top < before.bottom - 1 && before.top < box.bottom - 1;
    return box.bottom <= before.top + 1 || isLevel && box.right <= before.left + 1 ? [`${describe(e)} is shown before ${describe(boxes[i]!.e)}, and read after it`] : [];
  });
}
/** True when a chart has filled shapes in more than one color, and some of them share a pattern. It can't tell whether something else sets those apart. */
const manyFills = (chart: Element) => {
  const looks = new Map<string, string>();
  for (const e of [...chart.querySelectorAll<SVGElement>(":is(path, rect, circle, ellipse, polygon):not([data-decoration], .texture)")].filter(isShown)) {
    const { fill } = getComputedStyle(e), next = e.nextElementSibling;
    // One shape with the pattern is enough to say which color it goes with, whatever is drawn before or after it.
    if (fill !== "none" && !e.matches(".texture")) looks.set(fill, next?.matches(".texture") && isShown(next) && next.getAttribute("data-texture") || looks.get(fill) || "");
  }
  return new Set(looks.values()).size < looks.size;
};
