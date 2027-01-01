// A Likert chart of what people said, and a small one for each team, from survey answers with a row for each person.
import "@awrylabs/scrutable/multiples";
import "@awrylabs/scrutable/survey";
import { dashboard, table } from "@awrylabs/scrutable";

const answers = [
  { team: "Support", "I have the tools I need": "Agree", "My work is recognized": "Neutral", "I'd recommend working here": "Agree" },
  { team: "Support", "I have the tools I need": "Disagree", "My work is recognized": "Disagree", "I'd recommend working here": "Neutral" },
  { team: "Support", "I have the tools I need": "Strongly agree", "My work is recognized": "Agree", "I'd recommend working here": "Strongly agree" },
  { team: "Field", "I have the tools I need": "Strongly disagree", "My work is recognized": "Agree", "I'd recommend working here": "Agree" },
  { team: "Field", "I have the tools I need": "Disagree", "My work is recognized": "", "I'd recommend working here": "Disagree" },
  { team: "Field", "I have the tools I need": "Neutral", "My work is recognized": "Strongly agree", "I'd recommend working here": "Agree" },
];
const questions = ["I have the tools I need", "My work is recognized", "I'd recommend working here"] as const;
// The table needs a row for each answer, in place of a column for each question.
const rows = answers.flatMap(person => questions.map(question => ({ month: "2026-10", team: person.team, question, answer: person[question] || "No response", people: 1 })));
const scale = { column: "answer", order: ["Strongly disagree", "Disagree", "Neutral", "Agree", "Strongly agree"], none: ["No response"] };

export const show = (element: HTMLElement) => dashboard(element, {
  title: "Staff survey",
  filters: ["team"],
  table: table({
    source: "Staff survey", asOf: "2026-10-31", date: "month",
    columns: {
      month: { type: "date", label: "Month" },
      team: { type: "category", label: "Team" },
      question: { type: "category", label: "Question" },
      answer: { type: "category", label: "Answer" },
      people: { type: "number", label: "People", format: ",.0f", overTime: "last" },
    },
  }, rows),
  views: [
    { kind: "survey", title: "What people said", value: "people", by: "question", answers: scale, sides: true, width: "full" },
    { kind: "multiples", title: "Each team", by: "team", chart: { kind: "survey", value: "people", answers: scale } },
  ],
});
