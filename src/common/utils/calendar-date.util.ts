/** A calendar date with no time or zone: `YYYY-MM-DD` (ISO 8601, research P7). */
export const CALENDAR_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Parses a strict `YYYY-MM-DD` string into a `Date` at 00:00 UTC, the form Prisma stores in a
 * `date` column. The value must also be a real day: it's rebuilt with `Date.UTC` and compared
 * back, so an overflowing date such as `2001-02-30` (which `Date.UTC` rolls over to 2 March)
 * is rejected instead of silently changed.
 *
 * Years 0000–0099 are rejected too, because `Date.UTC` reads them as 1900–1999. No birth date
 * that old passes validation anyway.
 *
 * @param value - The candidate date string.
 * @returns The date at UTC midnight, or `null` if the format or the day is invalid.
 */
export function parseCalendarDate(value: string): Date | null {
  const match = CALENDAR_DATE_PATTERN.exec(value);
  if (!match) return null;
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  // Date.UTC counts months from 0, so January is 0.
  const date = new Date(Date.UTC(year, month - 1, day));
  const roundTrips =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return roundTrips ? date : null;
}

/**
 * Formats a date's UTC calendar day as `YYYY-MM-DD`. Uses UTC on purpose: a `date` column
 * comes back from Prisma at 00:00 UTC, and reading it in a local time zone west of UTC would
 * show the previous day.
 *
 * @param date - A valid `Date` (typically from a `date` column).
 * @returns The `YYYY-MM-DD` string.
 * @throws RangeError if `date` is an invalid `Date`.
 */
export function formatCalendarDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
