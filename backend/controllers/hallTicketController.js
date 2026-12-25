import Attendance from '../models/Attendance.js';
import ExamSchedule from '../models/ExamSchedule.js';
import FacultyAllocation from '../models/FacultyAllocation.js';
import Registration from '../models/Registration.js';
import SeatAllocation from '../models/SeatAllocation.js';
import Student from '../models/Student.js';
import { toUtcDay, todayIn } from '../utils/dates.js';
import { sessionKey } from '../utils/registrations.js';
import { createTicketCode, readTicketCode } from '../utils/ticketCode.js';

// The logged-in student's exams from today on, each with its QR code text.
export const getHallTicket = async (req, res) => {
  try {
    const student = await Student.findOne(
      { regNo: String(req.user.userId || '').trim().toLowerCase(), isActive: { $ne: false } },
      'name regNo department semester',
    ).lean();
    if (!student) return res.status(404).json({ message: 'No student record found for your login' });

    const today = toUtcDay(todayIn());
    const registrations = await Registration.find({ student: student._id }, 'exam').populate('exam').lean();
    const exams = registrations
      .map((r) => r.exam)
      .filter((exam) => exam && exam.isActive !== false && exam.date >= today)
      .sort((a, b) => a.date - b.date || b.time.localeCompare(a.time)); // FN before AN
    const seats = await SeatAllocation.find({ student: student._id, exam: { $in: exams.map((e) => e._id) } }).populate('room').lean();
    const seatByExam = new Map(seats.filter((s) => s.room).map((s) => [String(s.exam), s]));

    res.json({
      student,
      exams: exams.map((exam) => {
        const seat = seatByExam.get(String(exam._id));
        return {
          _id: exam._id,
          subject: exam.subject,
          subjectCode: exam.subjectCode,
          date: exam.date,
          time: exam.time,
          seat: seat
            ? { seatNumber: seat.seatNumber, room_no: seat.room.room_no, block: seat.room.block, floor_no: seat.room.floor_no }
            : null,
          code: createTicketCode(student._id, exam._id),
        };
      }),
    });
  } catch (error) {
    console.error('Error building hall ticket:', error);
    res.status(500).json({ message: 'Could not load the hall ticket' });
  }
};

// Looks up a scanned code for the invigilator on duty. It records nothing:
// the invigilator checks the student's ID card, then marks attendance.
export const scanHallTicket = async (req, res) => {
  try {
    const { code, date, time } = req.body;
    const ids = readTicketCode(code);
    if (!ids) return res.status(400).json({ message: 'This is not a valid ExamGrid hall ticket' });

    const day = toUtcDay(date);
    if (!day || !['FN', 'AN'].includes(time)) return res.status(400).json({ message: 'date and time (FN or AN) are required' });
    const session = sessionKey({ date: day, time });

    const duties = await FacultyAllocation.find({ facultyId: String(req.user.userId) }).populate('exam').lean();
    const duty = duties.find((d) => d.exam && sessionKey(d.exam) === session);
    if (!duty) return res.status(403).json({ message: 'You have no invigilation duty in this session' });

    const pair = { student: ids.studentId, exam: ids.examId };
    const [exam, student, registration, seat, attendance] = await Promise.all([
      ExamSchedule.findById(ids.examId, 'subject subjectCode date time isActive').lean(),
      Student.findById(ids.studentId, 'name regNo department semester isActive').lean(),
      Registration.exists(pair),
      SeatAllocation.findOne(pair).populate('room', 'room_no block floor_no').lean(),
      Attendance.findOne(pair, 'status markedAt').lean(),
    ]);
    if (!exam || exam.isActive === false || !student || student.isActive === false || !registration) {
      return res.status(404).json({ message: 'This student is not registered for this exam any more' });
    }
    if (sessionKey(exam) !== session) {
      return res.status(409).json({ message: `This code is for ${exam.subjectCode} on ${sessionKey(exam)}, not this session` });
    }
    if (!seat?.room) {
      return res.status(409).json({ message: `${student.name} (${student.regNo.toUpperCase()}) has no seat for ${exam.subjectCode} yet. Contact the exam cell.` });
    }
    if (String(seat.room._id) !== String(duty.room)) {
      return res.status(409).json({ message: `Wrong room: ${student.name} (${student.regNo.toUpperCase()}) sits in room ${seat.room.room_no}, seat ${seat.seatNumber}` });
    }
    res.json({ student, exam, room: seat.room, seatNumber: seat.seatNumber, attendance });
  } catch (error) {
    console.error('Error scanning hall ticket:', error);
    res.status(500).json({ message: 'Could not check the hall ticket' });
  }
};
