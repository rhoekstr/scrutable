// The things people fill in: a label, a menu or a box, and a place for what's wrong with it.
import { html, newId } from "../draw/dom.ts";

export type Choice = [value: string, label: string];
export type Control = {
  element: HTMLElement;
  /** Shows what's set now, such as after Undo. Something that's being typed stays. */
  sync(): void;
  /** Says what's wrong beside it, or nothing. */
  fail(text: string): void;
};
type Asked = { /** Unique in the panel, so focus can come back to it. */ key: string; label: string; help?: string | undefined };

function field({ key, label, help }: Asked, input: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, sync: () => void, isCheck = false): Control {
  const id = newId(), about = help ? html("p", { id: `${id}-help`, class: "soft" }, help) : undefined, wrong = html("p", { id: `${id}-wrong`, class: "ed-wrong", hidden: true });
  input.id = id; input.dataset.key = key;
  const mark = (name: string, value: string) => value ? input.setAttribute(name, value) : input.removeAttribute(name), describe = () => mark("aria-describedby", [!wrong.hidden && wrong.id, about?.id].filter(Boolean).join(" "));
  describe(); sync();
  const named = html("label", { for: id }, label);
  return {
    element: html("div", { class: isCheck ? "ed-field ed-check" : "ed-field" }, ...(isCheck ? [input, named] : [named, input]), about, wrong),
    sync,
    fail(text) { wrong.textContent = text; wrong.hidden = !text; mark("aria-invalid", text && "true"); describe(); },
  };
}
/** What someone typed and hasn't left yet isn't replaced. */
const isTyping = (input: HTMLElement) => (input.getRootNode() as ShadowRoot).activeElement === input;

/** A menu. `choices` is asked again each time, because other settings can change it. */
export function menu(asked: Asked, choices: () => Choice[], get: () => string, set: (value: string, control: Control) => void): Control {
  const input = html("select"); let was = "";
  const control = field(asked, input, () => {
    const all = choices(), now = get(), list = all.some(([value]) => value === now) ? all : [...all, [now, now || "Choose one"] as Choice], key = JSON.stringify(list);
    if (key !== was) { was = key; input.replaceChildren(...list.map(([value, label]) => html("option", { value }, label))); }
    input.value = now;
  });
  input.addEventListener("change", () => set(input.value, control));
  return control;
}
export function check(asked: Asked, get: () => boolean, set: (on: boolean, control: Control) => void): Control {
  const input = html("input", { type: "checkbox" }), control = field(asked, input, () => { input.checked = get(); }, true);
  input.addEventListener("change", () => set(input.checked, control));
  return control;
}
/** A box to type in. It's read when people leave it or press Enter, so half a word is never an answer. */
export function box(asked: Asked & { type?: "text" | "date"; /** What a phone's keyboard should show. */ mode?: "decimal"; lines?: number; hint?: () => string }, get: () => string, set: (text: string, control: Control) => void): Control {
  const input = asked.lines ? html("textarea", { rows: asked.lines }) : html("input", { type: asked.type ?? "text", inputmode: asked.mode, autocomplete: "off" }); let isWrong = false;
  const made = field(asked, input, () => { if (asked.hint) input.placeholder = asked.hint(); if (!isTyping(input) && !isWrong) input.value = get(); });
  // What's refused stays, so it can be fixed.
  const control: Control = { ...made, fail(text) { isWrong = !!text; made.fail(text); if (!text) made.sync(); } };
  const use = () => set(input.value.trim(), control);
  // A date is whole after the first digit of its year, so it waits for people to leave it.
  if (asked.type === "date") { let was = get(); const leave = () => { if (input.value !== (isWrong ? was : get())) use(); was = input.value; }; input.addEventListener("blur", leave); input.addEventListener("keydown", event => { if ((event as KeyboardEvent).key === "Enter") leave(); }); }
  else input.addEventListener("change", use);
  return control;
}
/** Some controls that go together, under one name. */
export const together = (name: string, ...controls: Control[]): Control => ({
  element: html("fieldset", {}, html("legend", {}, name), ...controls.map(c => c.element)), sync() { controls.forEach(c => c.sync()); }, fail(text) { controls[0]?.fail(text); },
});
