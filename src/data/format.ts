// One short code says how a number reads everywhere: on the chart, in the table and aloud.
import { TableError } from "./table.ts";

const SCALES = { "": 1, thousands: 1e3, millions: 1e6, billions: 1e9 } as const;
const LETTER = { "": "", thousands: "K", millions: "M", billions: "B" } as const;
type Scale = keyof typeof SCALES;

export type Format = {
  /** For charts and tables, such as "$4.2M". */
  short(value: number): string;
  /** For sentences and screen readers, such as "4.2 million dollars". */
  spoken(value: number): string;
  /** For a chart's header, such as "millions of dollars". Empty when there's nothing to add. */
  unit: string;
};

const made = new Map<string, Format>();
export function format(code: string): Format {
  let found = made.get(code);
  if (!found) made.set(code, found = make(code));
  return found;
}

function make(code: string): Format {
  const match = /^(\$?)(,?)\.(\d)([f%])(?: (thousands|millions|billions))?$/.exec(code);
  if (!match || (match[4] === "%" && (match[1] || match[5])))
    throw new TableError(`"${code}" isn't a number format. Try ",.0f" for 1,234, "$,.1f millions" for $4.2M, or ".1%" for 12.4%.`);
  const [, dollar, comma, digits, kind] = match, scale = (match[5] ?? "") as Scale;
  const percent = kind === "%", places = Number(digits);
  const plain = new Intl.NumberFormat("en-US", { minimumFractionDigits: places, maximumFractionDigits: places, useGrouping: comma === "," });

  const write = (value: number, wrap: (n: string) => string) => {
    if (Number.isNaN(value)) return "No data";
    const scaled = Math.abs(percent ? value * 100 : value / SCALES[scale]), smallest = 10 ** -places;
    // Something small is never shown as nothing.
    const tiny = value !== 0 && Number(scaled.toFixed(places)) === 0;
    const text = wrap(plain.format(tiny ? smallest : scaled));
    return tiny ? `${value < 0 ? "between 0 and −" : "less than "}${text}` : value < 0 ? `−${text}` : text;
  };
  const word = scale && ` ${scale.slice(0, -1)}`;
  return {
    short: value => write(value, n => percent ? `${n}%` : `${dollar}${n}${LETTER[scale]}`),
    spoken: value => write(value, n => percent ? `${n} percent` : `${n}${word}${dollar && " dollars"}`).replace("−", "minus "),
    unit: scale && [scale, dollar && "dollars"].filter(Boolean).join(" of "),
  };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-10" reads as "Oct 2026", and "2026-10-31" as "Oct 31, 2026". */
export function readDate(date: string): string {
  const [year, month, day] = date.split("-");
  return `${MONTHS[Number(month) - 1]} ${day ? `${Number(day)}, ` : ""}${year}`;
}
