// One short code says how a number reads everywhere: on the chart, in the table and aloud.
import { fail } from "./error.ts";

/** What each scale divides by, and its letter. */
const SCALES = { "": [1, ""], thousands: [1e3, "K"], millions: [1e6, "M"], billions: [1e9, "B"] } as const;

export type Format = {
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

export function format(code: string): Format {
  const match = /^(\$?)(,?)\.(\d)([f%])(?: (thousands|millions|billions))?$/.exec(code);
  if (!match || (match[4] === "%" && (match[1] || match[5])))
    return fail(`"${code}" isn't a number format. Try ",.0f" for 1,234, "$,.1f millions" for $4.2M, or ".1%" for 12.4%.`);
  const [, dollar, comma, digits, kind] = match, scale = (match[5] ?? "") as keyof typeof SCALES, [size, letter] = SCALES[scale];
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
  return {
    gap(difference, isSpoken) {
      if (Number.isNaN(difference)) return "No data";
      const size = Math.abs(difference), sign = isSpoken || !difference ? "" : difference < 0 ? "−" : "+";
      // The difference between 40% and 42% is 2 points, and not 2%.
      const text = percent ? write(size, n => `${n} ${n === "1" ? "point" : "points"}`) : (isSpoken ? spoken : short)(size);
      return !sign || !text.startsWith("less") ? sign + text : `${difference < 0 ? "Below" : "Above"} by ${text}`;
    },
    short, spoken,
    unit: scale && [scale, dollar && "dollars"].filter(Boolean).join(" of "),
    step: 10 ** -places * (percent ? 0.01 : size),
    isPercent: percent,
  };
}

/** How much a number grew, as a share of where it started. NaN when a percent would mislead: from zero, or from or to a number below it. */
export const growth = (now: number, before: number) => before > 0 && now >= 0 ? now / before - 1 : NaN;
const TENTHS = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** "5.2%", with no sign. */
export function readGrowth(share: number) {
  const percent = Math.abs(share) * 100;
  return percent && percent < 0.05 ? "less than 0.1%" : `${TENTHS.format(percent)}%`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-10" reads as "Oct 2026", and "2026-10-31" as "Oct 31, 2026". */
export function readDate(date: string): string {
  const [year, month, day] = date.split("-");
  return `${MONTHS[Number(month) - 1]} ${day ? `${Number(day)}, ` : ""}${year}`;
}
