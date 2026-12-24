import { APP_NAME, ORG_NAME } from '../config';

const LEFT = 15;
const RIGHT = 195; // A4 is 210 x 297 mm
const CARD_HEIGHT = 46;
const PAGE_BOTTOM = 280;

const SESSIONS = { FN: 'Forenoon (9:00 AM - 12:00 PM)', AN: 'Afternoon (2:00 PM - 5:00 PM)' };
// Exam dates are stored as midnight UTC, so they are read back in UTC.
const examDay = (date) =>
  new Date(date).toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });

/**
 * Builds the hall ticket PDF from GET /api/hall-ticket.
 * The PDF and QR libraries are loaded only when a ticket is downloaded.
 */
export async function buildHallTicketPdf({ student, exams }) {
  const [{ jsPDF }, { default: QRCode }] = await Promise.all([import('jspdf'), import('qrcode')]);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const write = (text, x, y, { size = 10, bold = false, grey = false, ...options } = {}) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(grey ? 100 : 20);
    doc.text(text, x, y, options);
  };
  const oneLine = (text, width, size, bold) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    const [first, ...rest] = doc.splitTextToSize(String(text), width);
    return rest.length ? `${first}...` : first;
  };

  write(oneLine(ORG_NAME || APP_NAME, 160, 15, true), LEFT, 20, { size: 15, bold: true });
  write('Examination hall ticket', LEFT, 27, { size: 11, grey: true });
  if (ORG_NAME) write(APP_NAME, RIGHT, 20, { size: 10, grey: true, align: 'right' });
  doc.setDrawColor(200);
  doc.line(LEFT, 31, RIGHT, 31);

  write(oneLine(student.name, 180, 14, true), LEFT, 40, { size: 14, bold: true });
  write(`Register number: ${student.regNo.toUpperCase()}`, LEFT, 47);
  write(`${student.department}, semester ${student.semester}`, RIGHT, 47, { align: 'right' });

  let y = 54;
  for (const exam of exams) {
    if (y + CARD_HEIGHT > PAGE_BOTTOM) {
      doc.addPage();
      y = 20;
    }
    doc.setDrawColor(200);
    doc.rect(LEFT, y, RIGHT - LEFT, CARD_HEIGHT);
    write(oneLine(exam.subject, 130, 12, true), LEFT + 5, y + 9, { size: 12, bold: true });
    write(exam.subjectCode, LEFT + 5, y + 15, { grey: true });
    write(`${examDay(exam.date)}, ${SESSIONS[exam.time] ?? exam.time}`, LEFT + 5, y + 24);
    if (exam.seat) {
      write(oneLine(`Room ${exam.seat.room_no}, ${exam.seat.block}, floor ${exam.seat.floor_no}`, 130, 10), LEFT + 5, y + 31);
      write(`Seat ${exam.seat.seatNumber}`, LEFT + 5, y + 39, { size: 12, bold: true });
    } else {
      write('Room and seat not assigned yet', LEFT + 5, y + 31);
    }
    const qr = await QRCode.toDataURL(exam.code, { errorCorrectionLevel: 'M', margin: 4, width: 480 });
    doc.addImage(qr, 'PNG', RIGHT - 43, y + 2, 42, 42, undefined, 'FAST'); // FAST compresses the image
    y += CARD_HEIGHT + 5;
  }

  if (y + 20 > PAGE_BOTTOM) {
    doc.addPage();
    y = 20;
  }
  write([
    'Bring this ticket and your student ID card. Report 30 minutes before the exam.',
    'Mobile phones and smartwatches are not permitted in the hall.',
    'Rooms can change. Check your dashboard on the exam day for the latest room.',
  ], LEFT, y + 5, { size: 9, grey: true });
  return doc;
}

export async function downloadHallTicket(ticket) {
  const doc = await buildHallTicketPdf(ticket);
  doc.save(`hall-ticket-${ticket.student.regNo}.pdf`);
}
