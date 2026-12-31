// One way to ask for answers, whether the counting runs in a worker or in the page.
import { Answers, isOthers, type Answer, type Item, type Question } from "./answer.ts";
import { fail, SpecError } from "./error.ts";
import { placeOf, type Filter } from "./filter.ts";
import type { Joined } from "./periods.ts";
import type { CodedColumn, Table } from "./table.ts";

/** Set when Scrutable is built. The page and the worker are separate files, and a browser can keep an old copy of one. */
declare const SCRUTABLE_BUILD: string | undefined;
export const BUILD = typeof SCRUTABLE_BUILD === "string" ? SCRUTABLE_BUILD : "source";

export type Ask =
  | { kind: "load"; build: string; table: Table; questions: Question[]; filters: string[]; each: Joined | undefined }
  | { kind: "filter"; filters: Filter[] };
export type Reply =
  | { kind: "ready" }
  | { kind: "loaded"; dates: string[]; rows: number; answers: Sent[] }
  | { kind: "filtered"; answers: (Sent | null)[] }
  /** The person building the page can fix this one. */
  | { kind: "mistake"; message: string }
  | { kind: "crashed"; message: string };

/** A map of flows can have thousands of pairs of places, each with three names. The page has the names already, so only the pairs' codes are sent. */
type Sent = Answer & { pairs?: Uint32Array };
export const pack = <A extends Answer | null>(answers: A[]) => answers.map(answer => {
  const pairs = answer?.items.flatMap(item => isOthers(item) || item.code === undefined ? [] : [item.code]);
  return pairs?.length ? { ...answer!, items: answer!.items.filter(isOthers), pairs: Uint32Array.from(pairs) } : answer;
}) as (A & Sent)[];
/** The names of each column's pairs, made once and only when something asks. */
const itemsOf = new WeakMap<CodedColumn, Item[]>();
function unpack<A extends Sent | null>(answers: A[], questions: Question[], { coded }: Table) {
  return answers.map((answer, i) => {
    if (!answer?.pairs) return answer;
    const { pairs, ...rest } = answer, column = coded[questions[i]!.by!]!, all = itemsOf.get(column) ?? [];
    itemsOf.set(column, all);
    return { ...rest, items: [...Array.from(pairs, code => all[code] ??= { name: column.names[code]!, groups: column.members![code]! }), ...rest.items] };
  }) as A[];
}

export type Counter = {
  dates: string[];
  /** Rows left after adding up the ones that match. */
  rows: number;
  first: Answer[];
  /** True when a worker does the counting. */
  background: boolean;
  /** Null means a view's answer hasn't changed. Wait for each call to finish before making the next. */
  filter(filters: Filter[]): Promise<(Answer | null)[]>;
  /** Anything still waiting for an answer is rejected. */
  stop(): void;
};

/** `each` joins the table's dates. `worker` is the address of scrutable-worker.js. Without it, or if it can't run, counting happens in the page. */
export async function startCounter(table: Table, questions: Question[], filters: string[], each?: Joined, worker?: string): Promise<Counter> {
  if (worker) try { return withBackup(await inWorker(table, questions, filters, each, ownAddress(worker)), () => inPage(table, questions, filters, each)); }
    catch (error) { if (error instanceof SpecError) throw error; }
  return inPage(table, questions, filters, each);
}

function inPage(table: Table, questions: Question[], filters: string[], each?: Joined): Counter {
  const answers = new Answers(table, questions, filters, each);
  return {
    dates: answers.dates, rows: answers.small.rows, first: answers.all(), background: false,
    filter: async changes => answers.filter(...changes),
    stop() {},
  };
}

/** If the worker crashes, the page takes over with the same filters on. */
function withBackup(counter: Counter, makeBackup: () => Counter): Counter {
  const latest = new Map<string, Filter>();
  let current = counter, stopped = false;
  return {
    ...counter,
    get background() { return current.background; },
    async filter(changes) {
      for (const f of changes) latest.set(placeOf(f), f);
      try { return await current.filter(changes); } catch (error) {
        if (stopped || !current.background || error instanceof SpecError) throw error;
        current.stop();
        current = makeBackup();
        const before = current.first;
        return (await current.filter([...latest.values()])).map((answer, i) => answer ?? before[i]!);
      }
    },
    stop() { stopped = true; current.stop(); },
  };
}

/** How long a worker gets to start, in milliseconds. A file that isn't Scrutable's worker never says it's ready. */
const PATIENCE = 5000;

async function inWorker(table: Table, questions: Question[], filters: string[], each: Joined | undefined, address: string): Promise<Counter> {
  const worker = new Worker(trusted(address), { type: "module" });
  let waiting: { done(reply: Reply): void; failed(error: Error): void } | undefined;
  worker.onmessage = ({ data }: MessageEvent<Reply>) => waiting?.done(data);
  worker.onerror = () => waiting?.failed(new Error("The worker couldn't run."));
  let stopped = false;
  const removed = () => new Error("The dashboard was removed."), next = () => new Promise<Reply>((done, failed) => { waiting = { done, failed }; });
  const stop = () => { stopped = true; worker.terminate(); waiting?.failed(removed()); };
  const ask = async <K extends Reply["kind"]>(message: Ask, expected: K) => {
    if (stopped) throw removed(); // A stopped worker would never answer.
    const coming = next();
    worker.postMessage(message);
    const reply = await coming;
    if (reply.kind === "mistake") throw new SpecError(reply.message);
    if (reply.kind !== expected) throw new Error(reply.kind === "crashed" ? reply.message : "The worker sent the wrong reply.");
    return reply as Extract<Reply, { kind: K }>;
  };
  const timer = setTimeout(() => waiting?.failed(new Error("The worker didn't start.")), PATIENCE);
  try {
    if ((await next()).kind !== "ready") throw new Error("That isn't Scrutable's worker.");
    clearTimeout(timer);
    const { dates, rows, answers } = await ask({ kind: "load", build: BUILD, table, questions, filters, each }, "loaded");
    return {
      dates, rows, first: unpack(answers, questions, table), background: true, stop,
      filter: async changes => unpack((await ask({ kind: "filter", filters: changes }, "filtered")).answers, questions, table),
    };
  } catch (error) { clearTimeout(timer); worker.terminate(); throw error; }
}

/** The worker is given the whole table, so it has to come from the page's own site. */
function ownAddress(address: string): string {
  let url: URL | undefined;
  try { url = new URL(address, location.href); } catch { /* Reported below. */ }
  if (!url || !/^https?:$/.test(url.protocol) || url.origin !== location.origin) return fail(`worker: "${address}" must be a file on this page's own site, such as "/scrutable-worker.js".`);
  return url.href;
}

/** Sites that turn on Trusted Types must allow the policy "scrutable-worker". Like the check above, it refuses other sites. */
let policy: { createScriptURL(address: string): string } | undefined;
function trusted(address: string): string {
  const types = (globalThis as { trustedTypes?: { createPolicy(name: string, rules: object): typeof policy } }).trustedTypes;
  policy ??= types?.createPolicy("scrutable-worker", { createScriptURL: ownAddress });
  return policy?.createScriptURL(address) ?? address;
}
