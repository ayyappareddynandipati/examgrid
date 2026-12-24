// Links seats to the invigilators on duty. A duty is recorded against one exam of
// the room, but it covers every paper written there in that session.
import FacultyAllocation from '../models/FacultyAllocation.js';
import SeatAllocation from '../models/SeatAllocation.js';
import { todayIn, toUtcDay } from './dates.js';
import { sessionKey } from './registrations.js';

/**
 * Checks that this invigilator may mark this student now: the student sits in
 * their room, in their session, and it is the exam day in India.
 * @returns {Promise<{ duty: object } | { error: string }>}
 */
export async function findMarkingDuty(facultyId, studentId, exam) {
  const seat = await SeatAllocation.findOne({ student: studentId, exam: exam._id }, 'room').lean();
  const duties = seat
    ? await FacultyAllocation.find({ facultyId: String(facultyId), room: seat.room }).populate('exam', 'date time').lean()
    : [];
  const duty = duties.find((d) => d.exam && sessionKey(d.exam) === sessionKey(exam));
  if (!duty) return { error: 'This student is not in your room for this exam' };
  if (toUtcDay(exam.date).toISOString().slice(0, 10) !== todayIn('Asia/Kolkata')) {
    return { error: 'Attendance can be changed only on the exam day. Ask the exam cell.' };
  }
  return { duty };
}

const isLabStaff = (duty) => /lab|technician/i.test(duty.designation || '');

/**
 * Adds invigilator: { facultyName } to each seat (null when nobody is assigned).
 * Seats need their exam filled in. Only the name is added: students must not get
 * staff IDs, emails or duties.
 */
export async function withInvigilatorName(seats) {
  const roomOf = (item) => String(item.room?._id ?? item.room);
  const duties = await FacultyAllocation.find({ room: { $in: seats.map(roomOf) } }, 'facultyName designation room exam')
    .populate('exam', 'date time')
    .lean();
  return seats.map((seat) => {
    const inRoom = duties.filter((d) => d.exam && roomOf(d) === roomOf(seat) && sessionKey(d.exam) === sessionKey(seat.exam));
    const duty = inRoom.find((d) => !isLabStaff(d)) ?? inRoom[0];
    return { ...seat, invigilator: duty ? { facultyName: duty.facultyName } : null };
  });
}
