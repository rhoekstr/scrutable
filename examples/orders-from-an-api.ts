// A sales dashboard with a total, a line chart, bars and a yes or no answer, from an API that sends an object for each order.
import { dashboard, table } from "@awrylabs/scrutable";

const orders = [ // const { orders } = await (await fetch("/api/orders")).json();
  { id: 1001, placedAt: "2026-09-03T14:05:00Z", channel: "Web", region: "North", total: 129.5, returned: false },
  { id: 1002, placedAt: "2026-09-11T09:41:00Z", channel: "Store", region: "South", total: 64, returned: false },
  { id: 1003, placedAt: "2026-09-27T18:20:00Z", channel: "Phone", region: "North", total: 310.25, returned: true },
  { id: 1004, placedAt: "2026-10-02T11:12:00Z", channel: "Web", region: "South", total: 88.75, returned: false },
  { id: 1005, placedAt: "2026-10-15T16:30:00Z", channel: "Web", region: "North", total: 42, returned: null },
  { id: 1006, placedAt: "2026-10-28T10:02:00Z", channel: "Store", region: "North", total: 205, returned: false },
  { id: 1007, placedAt: "2026-11-05T13:47:00Z", channel: "Web", region: "South", total: 510.9, returned: false },
  { id: 1008, placedAt: "2026-11-19T08:15:00Z", channel: "Phone", region: "South", total: null, returned: false },
  { id: 1009, placedAt: "2026-11-30T19:55:00Z", channel: "Store", region: "North", total: 77.4, returned: true },
];

export const show = (element: HTMLElement) => dashboard(element, {
  title: "Bike shop orders",
  filters: ["region"],
  each: "month", // The table has days, and the charts join them into months.
  table: table({
    source: "Shop API", asOf: "2026-11-30", date: "day",
    columns: {
      day: { type: "date", label: "Ordered" },
      channel: { type: "category", label: "Channel" },
      region: { type: "category", label: "Region" },
      total: { type: "number", label: "Sales", format: "$,.2f", overTime: "sum" },
      returned: { type: "yesno", label: "Returned", overTime: "sum" }, // "sum" counts every order, and not only the newest day's.
    },
  }, orders.map(order => ({ ...order, day: order.placedAt.slice(0, 10) }))), // A date has no time. These times end in Z, so this is the day in UTC. null is a number nobody knows.
  views: [
    { kind: "number", title: "Sales", value: "total" },
    { kind: "pill", title: "Returns", value: "returned" },
    { kind: "trend", title: "Sales over time", value: "total", by: "channel" },
    { kind: "bars", title: "Sales by region", value: "total", by: "region" },
  ],
});
