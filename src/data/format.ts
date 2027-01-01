// One short code says how a number reads everywhere: on the chart, in the table and aloud.
import { fail } from "./error.ts";

/** What each scale divides by, and its letter. */
const SCALES = { "": [1, ""], thousands: [1e3, "K"], millions: [1e6, "M"], billions: [1e9, "B"], trillions: [1e12, "T"] } as const;

export type Format = {
  /** What it was made from. */
  code: string;
  /** For charts and tables, such as "$4.2M". */
  short(value: number): string;
  /** For sentences and screen readers, such as "4.2 million dollars". */
  spoken(value: number): string;
  /** For a chart's header, such as "millions of dollars". Empty when there's nothing to add. */
  unit: string;
  /** The size of a difference, such as "+$0.3M" or "+2.1 points". In sentences, the sign is left out. */
  gap(difference: number, isSpoken?: boolean): string;
  /** The smallest difference this format can show. */
  step: number;
  isPercent: boolean;
};

const CODE = /^(\+?)(\$?)(,?)\.(\d)([f%])(?: (thousands|millions|billions|trillions))?$/;
export function format(code: string): Format {
  const match = CODE.exec(code);
  if (!match || (match[5] === "%" && (match[2] || match[6])))
    return fail(`"${code}" isn't a number format. Try ",.0f" for 1,234, "$,.1f millions" for $4.2M, or ".1%" for 12.4%. Put a + first for a change, such as +1,234.`);
  const [, plus, dollar, comma, digits, kind] = match, scale = (match[6] ?? "") as keyof typeof SCALES, [size, letter] = SCALES[scale];
  const percent = kind === "%", places = Number(digits);
  const plain = new Intl.NumberFormat("en-US", { minimumFractionDigits: places, maximumFractionDigits: places, useGrouping: comma === "," });

  const write = (value: number, wrap: (n: string) => string) => {
    if (Number.isNaN(value)) return "No data";
    const scaled = Math.abs(percent ? value * 100 : value / size), smallest = 10 ** -places;
    // Something small is never shown as nothing.
    const tiny = value !== 0 && Number(scaled.toFixed(places)) === 0;
    const text = wrap(plain.format(tiny ? smallest : scaled));
    return tiny ? `${value < 0 ? "between 0 and −" : "less than "}${text}` : value < 0 ? `−${text}` : text;
  };
  const word = scale && ` ${scale.slice(0, -1)}`;
  const short = (value: number) => write(value, n => percent ? `${n}%` : `${dollar}${n}${letter}`), spoken = (value: number) => write(value, n => percent ? `${n} percent` : `${n}${word}${dollar && " dollars"}`).replace("−", "minus ");
  /** With a + in the code, more than zero says so. Something too small to show has words in place of a sign. */
  const sign = (text: string, value: number, word: string) => plus && value > 0 && !text.startsWith("less") ? word + text : text;
  return {
    code,
    gap(difference, isSpoken) {
      if (Number.isNaN(difference)) return "No data";
      const size = Math.abs(difference), sign = isSpoken || !difference ? "" : difference < 0 ? "−" : "+";
      // The difference between 40% and 42% is 2 points, and not 2%.
      const text = percent ? write(size, n => `${n} ${n === "1" ? "point" : "points"}`) : (isSpoken ? spoken : short)(size);
      return !sign || !text.startsWith("less") ? sign + text : `${difference < 0 ? "Below" : "Above"} by ${text}`;
    },
    short: value => sign(short(value), value, "+"), spoken: value => sign(spoken(value), value, "plus "),
    unit: scale && [scale, dollar && "dollars"].filter(Boolean).join(" of "),
    step: 10 ** -places * (percent ? 0.01 : size),
    isPercent: percent,
  };
}

/** The longest a number can be on a chart, without its minus sign. "$1,234,567" fits, and "$1,234,567.89" doesn't. */
export const LONGEST = 10;
const MOST_PLACES = 2;
/**
 * The same format, shortened as little as it takes for the largest of these numbers to fit. First it gives up decimals, and then it counts in larger units.
 * Every number in a chart shares one format, so they stay easy to compare. It keeps enough decimals for the smallest one to show, up to 2.
 * A `difference` that has to show gets decimals too. Without that, 158.1M and 158.4M would both be 158M.
 */
export function fitted(usual: Format, numbers: Iterable<number>, longest = LONGEST, difference = 0): Format {
  let largest = 0, smallest = Infinity;
  for (const n of numbers) { const size = Math.abs(n); if (size > largest) largest = size; if (size && size < smallest) smallest = size; }
  const fits = (f: Format) => f.short(largest).length <= longest;
  if (usual.isPercent || !largest || fits(usual)) return usual;
  const [, plus, dollar, comma, digits, , scale = ""] = CODE.exec(usual.code)!, names = Object.keys(SCALES) as (keyof typeof SCALES)[], first = names.indexOf(scale as keyof typeof SCALES);
  const make = (places: number, name: string) => format(`${plus}${dollar}${comma}.${places}f${name && ` ${name}`}`);
  // "$12.5" isn't how anyone writes dollars and cents.
  for (let places = dollar && !scale ? 0 : Number(digits) - 1; places >= 0; places--) { const f = make(places, scale); if (fits(f)) return f; }
  let last = usual;
  for (const name of names.slice(first + 1)) {
    const [size] = SCALES[name], tens = (n: number) => Math.floor(Math.log10(n / size) + 1e-9);
    if (largest < size) break;
    // Decimals that still wouldn't show the smallest one are only in the way.
    const least = -tens(smallest) > MOST_PLACES ? 0 : -tens(smallest), fine = difference > 0 ? -tens(difference) : 0;
    for (let places = Math.min(MOST_PLACES, Math.max(0, 2 - tens(largest), least, fine)); places >= 0; places--) if (fits(last = make(places, name)) && largest < size * 1e4) return last;
  }
  return last;
}

/** The same format with no more decimals than these numbers need, for a scale: "0%", "50%" and "100%", and not "0.0%". */
export function plain(usual: Format, numbers: number[]): Format {
  const digits = Number(/\.(\d)/.exec(usual.code)![1]);
  for (let places = 0; places < digits; places++) {
    const f = format(usual.code.replace(/\.\d/, `.${places}`));
    if (numbers.every(n => Math.abs(n / f.step - Math.round(n / f.step)) < 1e-6)) return f;
  }
  return usual;
}

/** The shortest format that still writes each of these numbers exactly, for round numbers such as the ones on a scale. It's the usual one when they fit, or when none can. */
export function exactly(usual: Format, numbers: number[], longest = LONGEST): Format {
  const largest = Math.max(...numbers.map(Math.abs)), fits = (f: Format) => f.short(largest).length <= longest;
  if (usual.isPercent || !largest || fits(usual)) return usual;
  const [, plus, dollar, comma, digits, , scale = ""] = CODE.exec(usual.code)!, names = Object.keys(SCALES) as (keyof typeof SCALES)[];
  for (const name of names.slice(names.indexOf(scale as keyof typeof SCALES))) for (let places = 0; places <= MOST_PLACES; places++) {
    if (name === scale && (places >= Number(digits) || dollar && !scale && places)) break;
    const f = format(`${plus}${dollar}${comma}.${places}f${name && ` ${name}`}`);
    if (largest >= SCALES[name][0] && (name === scale || largest < SCALES[name][0] * 1e4) && fits(f) && numbers.every(n => Math.abs(n / f.step - Math.round(n / f.step)) < 1e-6)) return f;
  }
  return usual;
}

/** How much a number grew, as a share of where it started. NaN when a percent would mislead: from zero, or from or to a number below it. */
export const growth = (now: number, before: number) => before > 0 && now >= 0 ? now / before - 1 : NaN;
const TENTHS = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** "5.2%", with no sign. */
export function readGrowth(share: number) {
  const percent = Math.abs(share) * 100;
  return percent && percent < 0.05 ? "less than 0.1%" : `${TENTHS.format(percent)}%`;
}

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-10" reads as "Oct 2026", "2026-10-31" as "Oct 31, 2026", and "2026-Q4" as "Q4 2026". A year stays as it is. */
export function readDate(date: string): string {
  const [year, month, day] = date.split("-");
  if (!month) return date;
  if (month.startsWith("Q")) return `${month} ${year}`;
  if (date.endsWith("w")) return `Week of ${readDate(date.slice(0, -1))}`;
  return `${MONTHS[Number(month) - 1]} ${day ? `${Number(day)}, ` : ""}${year}`;
}
