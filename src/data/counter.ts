// One way to ask for answers, whether the counting runs in a worker or in the page.
import { Answers, type Answer, type Filter, type Question } from "./answer.ts";
import { TableError, type Table } from "./table.ts";

export type Ask =
  | { kind: "load"; table: Table; questions: Question[]; filters: string[] }
  | { kind: "filter"; filters: Filter[] };
export type Reply = { answers?: (Answer | null)[]; dates?: string[]; rows?: number; error?: string };

export type Counter = {
  dates: string[];
  /** Rows left after adding up the ones that match. */
  rows: number;
  first: Answer[];
  /** True when a worker does the counting. */
  background: boolean;
  /** Null means a view's answer hasn't changed. */
  filter(filters: Filter[]): Promise<(Answer | null)[]>;
  stop(): void;
};

/** `worker` is the address of scrutable-worker.js. Without it, or if it can't start, counting runs in the page. */
export async function startCounter(table: Table, questions: Question[], filters: string[], worker?: string): Promise<Counter> {
  if (worker) try { return await inWorker(table, questions, filters, worker); }
    catch (error) { if (error instanceof TableError) throw error; }
  const answers = new Answers(table, questions, filters);
  return {
    dates: answers.small.dates, rows: answers.small.rows, first: answers.all(), background: false,
    filter: async changes => answers.filter(...changes),
    stop() {},
  };
}

async function inWorker(table: Table, questions: Question[], filters: string[], address: string): Promise<Counter> {
  const worker = new Worker(trusted(address), { type: "module" });
  let settle: { done(reply: Reply): void; failed(error: Error): void } | undefined;
  worker.onmessage = ({ data }: MessageEvent<Reply>) => settle?.done(data);
  worker.onerror = () => settle?.failed(new Error("The worker couldn't run."));
  const ask = async (message: Ask) => {
    const reply = await new Promise<Reply>((done, failed) => { settle = { done, failed }; worker.postMessage(message); });
    if (reply.error) throw new TableError(reply.error);
    return reply;
  };
  try {
    const { dates, rows, answers } = await ask({ kind: "load", table, questions, filters });
    return {
      dates: dates!, rows: rows!, first: answers as Answer[], background: true,
      filter: async changes => (await ask({ kind: "filter", filters: changes })).answers!,
      stop: () => worker.terminate(),
    };
  } catch (error) { worker.terminate(); throw error; }
}

/** Sites that turn on Trusted Types must allow the policy "scrutable-worker". It only passes on the app's own address. */
let policy: { createScriptURL(address: string): string } | undefined;
function trusted(address: string): string {
  const types = (globalThis as { trustedTypes?: { createPolicy(name: string, rules: object): typeof policy } }).trustedTypes;
  policy ??= types?.createPolicy("scrutable-worker", { createScriptURL: (a: string) => a });
  return policy?.createScriptURL(address) ?? address;
}
