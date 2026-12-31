// Runs the counting in the background, so the page never freezes.
import { Answers } from "./answer.ts";
import { BUILD, pack, type Ask, type Reply } from "./counter.ts";
import { SpecError } from "./error.ts";

const page = self as unknown as { onmessage: (event: MessageEvent<Ask>) => void; postMessage(reply: Reply): void };
let answers: Answers | undefined;

page.onmessage = ({ data: ask }) => {
  try {
    if (ask.kind === "load") {
      if (ask.build !== BUILD) throw new Error("The worker is from a different version, so the page has to count.");
      answers = new Answers(ask.table, ask.questions, ask.filters, ask.each);
      page.postMessage({ kind: "loaded", dates: answers.dates, rows: answers.small.rows, answers: pack(answers.all()) });
    } else page.postMessage({ kind: "filtered", answers: pack(answers!.filter(...ask.filters)) });
  } catch (error) {
    page.postMessage({ kind: error instanceof SpecError ? "mistake" : "crashed", message: (error as Error).message });
  }
};
page.postMessage({ kind: "ready" });
