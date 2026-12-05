import { DateTime } from "luxon";

/** Tarayıcı / ayarlardan gelen IANA saat dilimi adı geçerli mi (örn. Europe/Berlin). */
export function isValidIanaTimeZone(zone: string): boolean {
  if (!zone || zone.length > 120) return false;
  return DateTime.now().setZone(zone).isValid;
}

/**
 * DB'deki timestamptz anını kullanıcının takvim gününe (YYYY-MM-DD) çevirir.
 * Streak ve günlük grafikler bu tarihle gruplanmalı; UTC günü değil.
 */
export function instantToCalendarDate(isoTimestamp: string, timeZone: string): string {
  const dt = DateTime.fromISO(isoTimestamp, { setZone: true });
  const zoned = dt.isValid ? dt.setZone(timeZone) : DateTime.fromJSDate(new Date(isoTimestamp)).setZone(timeZone);
  return zoned.toISODate() ?? "";
}

/** Bugünün tarihi (kullanıcı takviminde). */
export function getCalendarTodayIso(timeZone: string): string {
  return DateTime.now().setZone(timeZone).toISODate() ?? "";
}

/**
 * Bugün dahil son `count` takvim günü, eskiden yeniye [..., d-6, ..., bugün].
 */
export function getCalendarDatesEndingToday(timeZone: string, count: number): string[] {
  const out: string[] = [];
  const today = DateTime.now().setZone(timeZone).startOf("day");
  for (let i = count - 1; i >= 0; i -= 1) {
    out.push(today.minus({ days: i }).toISODate() ?? "");
  }
  return out;
}
