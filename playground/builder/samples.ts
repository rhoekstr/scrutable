// Made-up files to start the builder with. The places are real.
const MONTHS = Array.from({ length: 24 }, (_, i) => `${2025 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, "0")}`);
/** A number from 0 to 1 that looks random and is the same every time. */
const some = (...parts: number[]) => { let x = 2166136261; for (const part of parts) x = Math.imul(x ^ part + 1, 16777619) ^ x >>> 13; return (x >>> 0) % 1000 / 1000; };
const file = (head: string, rows: (string | number)[][]) => [head, ...rows.map(row => row.join(","))].join("\n");

const BRANCHES: [name: string, visits: number, grows: number][] = [["Central", 8200, 20], ["Riverside", 3600, 65], ["Hilltop", 2400, -18], ["Lakeside", 1900, 30], ["Westgate", 1300, 5]];
const KINDS = ["Books", "Computers", "Events"], PARTS = [0.55, 0.25, 0.2];
const COUNTIES: [county: string, state: string, homes: number, share: number][] = [
  ["Buncombe County", "North Carolina", 112400, 0.09], ["Jackson County", "North Carolina", 17200, 0.24], ["Wake County", "North Carolina", 441000, 0.04], ["Robeson County", "North Carolina", 46100, 0.27],
  ["Holmes County", "Ohio", 13100, 0.38], ["Franklin County", "Ohio", 541000, 0.06], ["Athens County", "Ohio", 23300, 0.21],
  ["Knox County", "Tennessee", 196000, 0.07], ["Hancock County", "Tennessee", 2700, 0.41], ["Shelby County", "Tennessee", 354000, 0.14],
  ["Harris County", "Texas", 1690000, 0.1], ["Presidio County", "Texas", 2600, 0.36], ["Travis County", "Texas", 548000, 0.05],
];
/** Each time a permit got to a step: most go straight through, some go back, and some are still waiting. */
const LOG = Array.from({ length: 160 }, (_, i) => {
  let day = Math.floor(i * 1.05); const rows: string[][] = [], go = (step: string, wait: number) => { if (day < 181) rows.push([`P-${1001 + i}`, ["Building", "Electrical", "Sign"][Math.floor(some(i, 11) * 3)]!, step, new Date(Date.UTC(2026, 6, 1 + day)).toISOString().slice(0, 10)]); day += 1 + Math.round(wait * (0.5 + some(i, rows.length, 12))); };
  go("Intake", 2); go("Plan review", 16 + i / 12);
  if (some(i, 13) < 0.3) { go("Changes needed", 9); go("Plan review", 7); }
  go("Inspection", 8); go(some(i, 14) < 0.9 ? "Issued" : "Denied", 0);
  return rows;
}).flat();
const ANSWERS = ["Strongly disagree", "Disagree", "Neutral", "Agree", "Strongly agree"], QUESTIONS: [text: string, middle: number][] = [["My work matters", 3.3], ["I have the tools I need", 2.5], ["My manager listens", 2.9], ["I can grow here", 1.9]];

export const SAMPLES: Record<string, string> = {
  "library_visits.csv": file("month,branch,reason,visits,cost", MONTHS.flatMap((month, m) => BRANCHES.flatMap(([branch, visits, grows], b) => KINDS.map((kind, k) => { const many = Math.round((visits + grows * m) * PARTS[k]! * (0.9 + some(m, b, k) / 5) * (k === 2 && m % 12 > 4 && m % 12 < 8 ? 1.6 : 1)); return [month, branch, kind, many, `$${(many * (2.1 + k * 0.7)).toFixed(2)}`]; })))),
  "home_internet.csv": file("county,state,homes,homes_without_internet", COUNTIES.map(([county, state, homes, share]) => [`"${county}, ${state}"`, state, homes, Math.round(homes * share)])),
  "staff_survey.csv": file("team,question,answer", ["Parks", "Library", "Water"].flatMap((team, t) => QUESTIONS.flatMap(([question, middle], q) => Array.from({ length: 40 }, (_, i) => [team, question, ANSWERS[Math.max(0, Math.min(4, Math.round(middle - t * 0.4 + (some(t, q, i) + some(i, q, t, 7) - 1) * 3)))]!])))),
  "permit_steps.csv": file("permit,type,step,date", LOG),
  "inspections.csv": file("date,district,type,minutes,passed", Array.from({ length: 360 }, (_, i) => [`2026-${String(i % 12 + 1).padStart(2, "0")}-${String(1 + Math.floor(some(i, 1) * 28)).padStart(2, "0")}`, ["North", "South", "East"][Math.floor(some(i, 2) * 3)]!, ["Food", "Building", "Pool", "Elevator"][Math.floor(some(i, 3) ** 1.5 * 4)]!, Math.round(20 + some(i, 4) * 40 + some(i, 5) ** 6 * 140), some(i, 6) < 0.83 ? "yes" : "no"])),
};
