// Eleven files like the ones people have, each with its own shape. The names and numbers are made up.
const lines = (head: string, rows: unknown[][], mark = ",") => [head, ...rows.map(row => row.join(mark))].join("\n"), times = <T>(many: number, make: (i: number) => T) => Array.from({ length: many }, (_, i) => make(i));
const MONTHS = times(24, i => `${2025 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, "0")}`), DEPARTMENTS = ["Fire", "Parks", "Water", "Library"];

export const FILES: Record<string, string> = {
  // A month, a category, and counts at a moment.
  "employees_by_month.csv": lines("month,department,employees,hired,overtime_cost", MONTHS.flatMap((month, m) => DEPARTMENTS.map((name, d) => [month, name, 120 + 10 * d + m, (m + d) % 5, `"$${(1000 + 90 * m + 35 * d).toLocaleString("en")}.50"`]))),
  // A row for each answer, from a survey tool.
  "survey.csv": lines("Respondent ID,Question,Answer", times(120, i => [1000 + i, ["Training is useful", "My desk is quiet", "I know my goals"][i % 3], ["Agree", "Strongly agree", "Neutral", "Disagree", "Strongly disagree", "Agree", "N/A"][i % 7]])),
  // Where things are, with no date.
  "sites.csv": lines("Site,Type,Latitude,Longitude,Visits", [["Raleigh", "Office", 35.78, -78.64, 50], ["Asheville", "Library", 35.6, -82.55, 30], ["Dallas", "Office", 32.78, -96.8, 40], ["Austin", "Library", 30.27, -97.74, 12], ["Boise", "Office", 43.62, -116.2, 7]]),
  // Counties, with their states.
  "homes_by_county.csv": lines("County;State;Homes;Offline", [["Wake County, North Carolina", "North Carolina", 480, 31], ["Buncombe County, North Carolina", "North Carolina", 120, 18], ["Dallas County, Texas", "Texas", 990, 88], ["Travis County, Texas", "Texas", 560, 30], ["Ada County, Idaho", "Idaho", 200, 21]], ";"),
  // More than one thing in a cell.
  "training.csv": lines("name,office,courses,passed", times(60, i => [`Person ${i + 1}`, ["North", "South"][i % 2], ["Safety; First aid", "Safety", "First aid", "Safety; First aid; Driving", ""][i % 5], ["yes", "no", "yes", ""][i % 4]])),
  // A row for each thing that happened, on a day.
  "inspections.csv": lines("Inspected on,Inspector,Result,Minutes", times(90, i => [`${i % 12 + 1}/${i % 28 + 1}/2026`, ["Lee", "Ortiz", "Patel"][i % 3], i % 5 ? "Pass" : "Fail", 20 + i * 7 % 45])),
  // Only names and amounts, pasted from a spreadsheet.
  "budget.txt": lines("Program\tPlanned\tSpent", [["Roads", "$1,200,000", "$1,350,000"], ["Parks", "$640,000", "$600,500"], ["Libraries", "$310,000", "($4,000)"]], "\t"),
  // From one place to another.
  "moves.csv": lines("from_state,to_state,people", [["Ohio", "Texas", 120], ["Texas", "Ohio", 60], ["Ohio", "Florida", 90], ["Florida", "Georgia", 75], ["Georgia", "Texas", 40]]),
  // A row each time something got to a step, with the time of day, in no order.
  "permit_log.csv": lines("permit,step,office,arrived", times(40, i => { const day = (add: number) => { const at = new Date(Date.UTC(2026, 0, 1 + i * 4 + add * (6 + i % 5))); return `${at.getUTCMonth() + 1}/${at.getUTCDate()}/2026 ${["9:30 AM", "11:45 AM", "2:10 PM"][add]}`; }, at = (step: string, add: number) => [`P-${100 + i}`, step, i % 3 ? "North" : "South", day(add)];
    return [...(i % 2 ? [at("Review", 1)] : []), at("Intake", 0), ...(i % 4 ? [at(i % 5 ? "Issued" : "Denied", 2)] : []), ...(i % 2 ? [] : [at("Review", 1)])]; }).flat()),
  // Two measurements about each thing.
  "trees.json": JSON.stringify({ trees: times(80, i => ({ species: ["Oak", "Pine"][i % 2], age: 5 + i * 13 % 70, height_ft: 10 + (i * 13 % 70) * 0.8 + i % 7 })) }),
  // Years, shares, a title line over the table, and a missing number.
  "graduation.csv": `Graduation by school,,\nYear,School,Graduation rate,Students\n${times(12, i => [2021 + Math.floor(i / 2), ["East High", "West High"][i % 2], i === 3 ? "n/a" : `${78 + i}.5%`, 300 + i].join(",")).join("\n")}`,
};
