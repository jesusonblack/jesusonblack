const MINUTE_MS = 60_000;

export const minutes = (n: number): number => n * MINUTE_MS;

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function zonedParts(date: Date, timeZone: string): ZonedParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

/** Offset of `timeZone` from UTC at `date`, in milliseconds. */
function offsetMs(date: Date, timeZone: string): number {
  const p = zonedParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - (date.getTime() - date.getMilliseconds());
}

/** The instant of a local wall-clock time in `timeZone`. */
export function zonedTime(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): Date {
  const guess = new Date(Date.UTC(year, month - 1, day, hour, minute));
  const first = new Date(guess.getTime() - offsetMs(guess, timeZone));
  // Second pass settles times next to an offset change.
  return new Date(guess.getTime() - offsetMs(first, timeZone));
}

/** Local calendar date of `date` in `timeZone`. */
export function zonedDate(
  date: Date,
  timeZone: string,
): { year: number; month: number; day: number } {
  const { year, month, day } = zonedParts(date, timeZone);
  return { year, month, day };
}

const pad = (n: number, width = 2): string => String(n).padStart(width, "0");

/** "YYYY-MM-DD HH:MM" (or a custom pattern) in `timeZone`. */
export function formatZoned(date: Date, timeZone: string, pattern = "YYYY-MM-DD HH:mm"): string {
  const p = zonedParts(date, timeZone);
  return pattern
    .replace("YYYY", String(p.year))
    .replace("MM", pad(p.month))
    .replace("DD", pad(p.day))
    .replace("HH", pad(p.hour))
    .replace("mm", pad(p.minute))
    .replace("ss", pad(p.second));
}

/** Parses Graph API timestamps such as "2026-12-02T10:37:49+0000". */
export function parseGraphTimestamp(value: string): Date {
  const normalized = value.replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) throw new Error(`Invalid timestamp: ${value}`);
  return date;
}
