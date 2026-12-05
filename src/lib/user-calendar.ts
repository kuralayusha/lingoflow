import { DateTime } from "luxon";

/** Whether an IANA time zone name from the browser / settings is valid (e.g. Europe/Berlin). */
export function isValidIanaTimeZone(zone: string): boolean {
  if (!zone || zone.length > 120) return false;
  return DateTime.now().setZone(zone).isValid;
}

/**
 * Converts a timestamptz instant from the DB to the user's calendar day (YYYY-MM-DD).
 * Daily charts must group by this date, not the UTC day.
 */
export function instantToCalendarDate(isoTimestamp: string, timeZone: string): string {
  const dt = DateTime.fromISO(isoTimestamp, { setZone: true });
  const zoned = dt.isValid ? dt.setZone(timeZone) : DateTime.fromJSDate(new Date(isoTimestamp)).setZone(timeZone);
  return zoned.toISODate() ?? "";
}

/** Today's date in the user's calendar. */
export function getCalendarTodayIso(timeZone: string): string {
  return DateTime.now().setZone(timeZone).toISODate() ?? "";
}

/**
 * The last `count` calendar days including today, oldest first [..., d-6, ..., today].
 */
export function getCalendarDatesEndingToday(timeZone: string, count: number): string[] {
  const out: string[] = [];
  const today = DateTime.now().setZone(timeZone).startOf("day");
  for (let i = count - 1; i >= 0; i -= 1) {
    out.push(today.minus({ days: i }).toISODate() ?? "");
  }
  return out;
}
