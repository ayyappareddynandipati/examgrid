import * as XLSX from 'xlsx';
import { parse, isValid } from 'date-fns';

const pad = (n) => String(n).padStart(2, '0');
const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

// Text formats tried in order. Day-first comes before month-first, so an
// ambiguous "05/06/2026" is read as 5 June (the usual format in India).
const TEXT_FORMATS = [
  'yyyy-MM-dd', 'yyyy/MM/dd',
  'dd-MM-yyyy', 'dd/MM/yyyy', 'dd.MM.yyyy',
  'MM/dd/yyyy', 'MM-dd-yyyy',
  'dd-MM-yy', 'dd/MM/yy',
  'dd MMM yyyy', 'd MMM yyyy', 'MMM dd, yyyy', 'MMM d, yyyy', 'dd-MMM-yyyy',
];

/**
 * Turns a date cell from an uploaded spreadsheet into "yyyy-MM-dd", or null.
 * Handles real Excel date cells (serial numbers), Date objects and common
 * text formats. Works the same in every time zone.
 */
export function excelDateToISO(value) {
  if (value === undefined || value === null || value === '') return null;

  if (typeof value === 'number') {
    const p = XLSX.SSF.parse_date_code(value);
    return p && p.y > 1900 ? ymd(p.y, p.m, p.d) : null;
  }

  if (value instanceof Date) {
    return isValid(value) ? ymd(value.getFullYear(), value.getMonth() + 1, value.getDate()) : null;
  }

  const text = String(value).trim();
  // Full ISO timestamps: keep the calendar date as written.
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})T/);
  if (iso) return ymd(iso[1], iso[2], iso[3]);

  for (const format of TEXT_FORMATS) {
    const d = parse(text, format, new Date(2000, 0, 1));
    if (isValid(d) && d.getFullYear() > 1900) {
      return ymd(d.getFullYear(), d.getMonth() + 1, d.getDate());
    }
  }
  return null;
}
