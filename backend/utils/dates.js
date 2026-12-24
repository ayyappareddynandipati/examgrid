import { parse, isValid } from 'date-fns';

const TEXT_FORMATS = [
  'dd-MM-yyyy', 'dd/MM/yyyy', 'yyyy/MM/dd', 'MM/dd/yyyy',
  'dd MMM yyyy', 'MMM dd, yyyy', 'dd-MM-yy', 'MM/dd/yy',
];

/**
 * Returns a Date at 00:00 UTC of the given calendar day, or null.
 * The result is the same whatever time zone the server runs in.
 * Accepts "yyyy-MM-dd", ISO timestamps, Date objects, Excel serial numbers
 * and the text formats above.
 */
export function toUtcDay(value) {
  if (value === undefined || value === null || value === '') return null;

  if (typeof value === 'number') {
    // Excel serial: day 0 = 1899-12-30.
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(value) * 86400000);
    return isNaN(d) ? null : d;
  }

  if (value instanceof Date) {
    return isNaN(value) ? null : new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
  }

  const text = String(value).trim();
  const ymd = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);
  if (ymd) return new Date(Date.UTC(+ymd[1], +ymd[2] - 1, +ymd[3]));

  for (const format of TEXT_FORMATS) {
    const d = parse(text, format, new Date(2000, 0, 1));
    if (isValid(d) && d.getFullYear() > 1900) {
      return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    }
  }
  return null;
}

/** Today's date (yyyy-mm-dd) in the given time zone. */
export function todayIn(timeZone = 'Asia/Kolkata') {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
