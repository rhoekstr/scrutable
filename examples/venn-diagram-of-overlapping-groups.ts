// A donut that works like a Venn diagram, from people who can be in several groups at once.
import "@awrylabs/scrutable/overlap";
import { dashboard, table } from "@awrylabs/scrutable";

const staff = [ // A row for each combination of courses, with how many people took exactly those.
  { courses: ["Safety"], office: "East", people: 64 }, { courses: ["Driving"], office: "East", people: 31 }, { courses: ["First aid"], office: "East", people: 22 },
  { courses: ["Safety", "Driving"], office: "East", people: 27 }, { courses: ["Safety", "First aid"], office: "West", people: 18 }, { courses: ["Driving", "First aid"], office: "West", people: 9 },
  { courses: ["Safety", "Driving", "First aid"], office: "West", people: 12 }, { courses: [], office: "West", people: 40 }, // An empty list is in none of them.
];

export const show = (element: HTMLElement) => dashboard(element, {
  title: "Training",
  filters: ["office"],
  table: table({
    source: "Training records", asOf: "2026-12-31", date: "month",
    columns: {
      month: { type: "date", label: "Month" },
      courses: { type: "groups", label: "Courses" }, // "groups" is for a list of names in each row, so nobody is counted twice.
      office: { type: "category", label: "Office" },
      people: { type: "number", label: "People", format: ",.0f", overTime: "last" },
    },
  }, staff.map(row => ({ ...row, month: "2026-12" }))),
  views: [
    { kind: "overlap", title: "Who took which courses", value: "people", by: "courses", list: true, width: "full" }, // It needs 2 or 3 groups. For more, use bars.
    { kind: "bars", title: "Every combination", value: "people", by: "courses" }, // A bar for each combination, such as "Safety only", and not for each course.
    { kind: "bars", title: "People in each office", value: "people", by: "office" },
  ],
});
