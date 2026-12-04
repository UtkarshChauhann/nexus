export const STUDY_TIMEZONE = "Asia/Kolkata";

export function isStudyDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(`${value}T12:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Calendar arithmetic on date keys, not conversion of UTC event timestamps. */
export function shiftStudyDate(key: string, days: number): string {
  if (!isStudyDateKey(key) || !Number.isInteger(days)) throw new RangeError("Invalid study date.");
  const date = new Date(`${key}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  const result = date.toISOString().slice(0, 10);
  if (!isStudyDateKey(result)) throw new RangeError("Study date is outside the supported calendar.");
  return result;
}

export function getStudyWeek(key: string): string[] {
  if (!isStudyDateKey(key)) throw new RangeError("Invalid study date.");
  const weekday = new Date(`${key}T12:00:00.000Z`).getUTCDay();
  const monday = shiftStudyDate(key, -((weekday + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => shiftStudyDate(monday, index));
}

export function formatStudyDate(key: string, options: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" }) {
  if (!isStudyDateKey(key)) throw new RangeError("Invalid study date.");
  return new Intl.DateTimeFormat("en-IN", { ...options, timeZone: STUDY_TIMEZONE }).format(new Date(`${key}T12:00:00.000Z`));
}

/** UTC instant in; local study calendar date out. Never use this as an event timestamp. */
export function getStudyDay(instant: Date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: STUDY_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);

  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value;

  return {
    key: `${value("year")}-${value("month")}-${value("day")}`,
    label: new Intl.DateTimeFormat("en-IN", {
      timeZone: STUDY_TIMEZONE,
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(instant),
  };
}
