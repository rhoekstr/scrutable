// A distribution with a box plot, in place of a histogram, and a density field, in place of a crowded scatter plot, from a row for each person.
import "@awrylabs/scrutable/density";
import "@awrylabs/scrutable/distribution";
import { dashboard, table } from "@awrylabs/scrutable";

// 600 made-up visits. Each row is one visit, because these charts look at every row's own number.
const visits = Array.from({ length: 600 }, (_, i) => {
  const luck = (step: number) => (i * step % 601) / 601, age = Math.round(18 + luck(37) * 62), wait = Math.round(4 + age / 6 + (luck(101) + luck(211) + luck(307)) * 11) + (i % 97 ? 0 : 60);
  return { day: `2026-12-${String(i % 28 + 1).padStart(2, "0")}`, clinic: ["Downtown", "Lakeside"][i % 2]!, age, wait };
});

const own = (label: string) => ({ type: "number", label, format: ",.0f", across: "none", overTime: "all" }) as const; // "none", because ages mean nothing added up. "all" counts every date.
export const show = (element: HTMLElement) => dashboard(element, {
  title: "Waiting at the clinic",
  filters: ["clinic"],
  table: table({
    source: "Front desk", asOf: "2026-12-28", date: "day",
    columns: { day: { type: "date", label: "Day" }, clinic: { type: "category", label: "Clinic" }, age: own("Age"), wait: own("Minutes waiting") },
  }, visits),
  views: [
    { kind: "distribution", title: "How long people wait", value: "wait", boxplot: true },
    { kind: "distribution", title: "At each clinic", value: "wait", by: "clinic" },
    { kind: "density", title: "Waiting time and age", value: "wait", along: "age", width: "full" }, // value goes up, and along goes across.
  ],
});
