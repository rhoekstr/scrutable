// The lists that people choose names from: a menu for one column, and a search through all of them.
import { findNames, type Found } from "../data/find.ts";
import { button, html } from "./dom.ts";
import { Drop } from "./drop.ts";

/** The most names a list shows at once. The rest are a few letters away. */
const MOST = 100;
/** A menu with more names than this has a search field. */
const FEW = 10;

export type Names = {
  /** Every name someone can choose, in order. */
  all(): Found[];
  labelOf(column: string): string;
  isChosen(found: Found): boolean;
  /** Chooses a name, or lets it go. */
  toggle(found: Found): void;
  /** Lets every name in these lists go, and the layers of a map that are under them. */
  clear(): void;
  say(text: string): void;
  /** After it closes. */
  closed(): void;
};

export class Choices extends Drop {
  private names: Names;
  private isSearch: boolean;
  private field: HTMLInputElement | undefined;
  private list = html("div", { class: "options" });
  private all: Found[] = [];
  private rows: { row: HTMLElement; found: Found }[] = [];
  private clearing: HTMLElement;

  /** With a field, typing in it opens the list. With a button, pressing it does. */
  constructor(label: string, names: Names, opener: HTMLButtonElement | HTMLInputElement) {
    super(label, opener);
    this.names = names; this.isSearch = opener.matches("input");
    if (this.isSearch) this.listen(opener as HTMLInputElement);
    this.clearing = button(() => { this.names.clear(); this.close(); }, { class: "small" }, "Show all");
  }

  private listen(field: HTMLInputElement) {
    this.field = field;
    field.addEventListener("input", () => {
      if (this.isSearch && !field.value.trim()) this.close(); else if (this.isOpen) this.show(); else this.open();
    });
    field.addEventListener("keydown", event => {
      if (event.key === "Enter" && this.isOpen && field.value.trim() && this.rows[0]) { event.preventDefault(); this.rows[0].row.click(); }
    });
  }

  protected override fill() {
    this.all = this.names.all();
    if (!this.isSearch) {
      this.field = undefined;
      const label = this.box.getAttribute("aria-label")!;
      if (this.all.length > FEW) this.listen(html("input", { type: "search", class: "find", autocomplete: "off", spellcheck: "false", placeholder: "Find", "aria-label": `Find: ${label}` }));
      // What's chosen comes first when the list is too long to show it all.
      if (this.all.length > MOST) this.all.sort((a, b) => Number(this.names.isChosen(b)) - Number(this.names.isChosen(a)));
      this.box.replaceChildren(...this.field ? [this.field] : [], this.list, this.clearing);
    } else this.box.replaceChildren(this.list);
    this.show();
  }
  /** A closed list keeps nothing, so it costs nothing. */
  protected override closed() { this.all = []; this.rows = []; this.list.replaceChildren(); this.names.closed(); }
  protected override get canOpen() { return !this.isSearch || !!this.field?.value.trim(); }
  protected override get stops() { return [...this.field ? [this.field] : [], ...this.rows.map(r => r.row), ...this.clearing.checkVisibility() ? [this.clearing] : []]; }

  /** Lists what matches the words in the field. */
  private show() {
    const typed = this.field?.value ?? "", found = findNames(typed, this.all);
    const shown = found.slice(0, MOST), left = found.length - shown.length, columns = [...new Set(shown.map(f => f.column))];
    this.rows = [];
    this.list.replaceChildren(...columns.map(column => {
      const label = this.names.labelOf(column), rows = shown.filter(f => f.column === column).map(found => {
        const row = button(() => this.names.toggle(found), { class: "option", role: "checkbox" }, found.name);
        this.rows.push({ row, found });
        return row;
      });
      return this.isSearch ? html("div", { role: "group", "aria-label": label }, html("p", { class: "soft" }, label), ...rows) : html("div", {}, ...rows);
    }), ...left || !found.length ? [html("p", { class: "soft" }, found.length ? `${left.toLocaleString("en-US")} more. Type to find them.` : "Nothing found")] : []);
    this.list.scrollTop = 0;
    this.update();
    if (typed.trim()) this.names.say(found.length ? `${found.length.toLocaleString("en-US")} found` : "Nothing found");
  }

  /** Puts the list in step with the filters. */
  update() {
    if (!this.isOpen) return;
    for (const { row, found } of this.rows) row.setAttribute("aria-checked", String(this.names.isChosen(found)));
    if (this.isSearch) return;
    const isNone = !this.all.some(f => this.names.isChosen(f));
    if (isNone && this.clearing.matches(":focus")) this.opener.focus({ preventScroll: true });
    this.clearing.hidden = isNone;
  }
}
