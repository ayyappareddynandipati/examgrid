// The text inside a hall ticket's QR code: "EG1.<student id>.<exam id>.<signature>".
// Only the server can make the signature, so a changed or home-made code is refused.
// It holds no room or seat: those are looked up at scan time, so a ticket printed
// before a room change still works.
import crypto from 'node:crypto';

const VERSION = 'EG1';
const FORMAT = /^EG1\.([0-9a-f]{24})\.([0-9a-f]{24})\.([\w-]{43})$/;

const sign = (studentId, examId) =>
  crypto.createHmac('sha256', process.env.JWT_SECRET)
    .update(`hall-ticket:${studentId}:${examId}`)
    .digest('base64url');

export const createTicketCode = (studentId, examId) =>
  [VERSION, studentId, examId, sign(studentId, examId)].join('.');

/** Returns { studentId, examId } for a genuine code, or null. */
export function readTicketCode(code) {
  const match = typeof code === 'string' && code.trim().match(FORMAT);
  if (!match) return null;
  const [, studentId, examId, signature] = match;
  // Compares in constant time, so response times give nothing away about the signature.
  const genuine = crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(sign(studentId, examId)));
  return genuine ? { studentId, examId } : null;
}
