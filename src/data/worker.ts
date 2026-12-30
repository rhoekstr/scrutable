// Runs the counting in the background, so the page never freezes.
import { Answers } from "./answer.ts";
import type { Ask, Reply } from "./counter.ts";
import { SpecError } from "./error.ts";

const page = self as unknown as { onmessage: (event: MessageEvent<Ask>) => void; postMessage(reply: Reply): void };
let answers: Answers | undefined;

page.onmessage = ({ data: ask }) => {
  try {
    if (ask.kind === "load") {
      answers = new Answers(ask.table, ask.questions, ask.filters);
      page.postMessage({ kind: "loaded", dates: answers.small.dates, rows: answers.small.rows, answers: answers.all() });
    } else page.postMessage({ kind: "filtered", answers: answers!.filter(...ask.filters) });
  } catch (error) {
    page.postMessage({ kind: error instanceof SpecError ? "mistake" : "crashed", message: (error as Error).message });
  }
};
