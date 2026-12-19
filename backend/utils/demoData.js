// Demo data for the public site: a small exam setup whose dates move with the
// calendar, so a visitor always finds an exam "today".
//
// refreshDemoData() rebuilds only the demo exams (the subject codes below) and
// everything attached to them: seats, invigilator duties, attendance, help
// requests and room swaps. Other exams, rooms in use and the admin account are
// left alone. Demo logins are reset to the password "pass123" and are all
// read-only: visitors can look at everything but change nothing.
import bcrypt from 'bcryptjs';
import Room from '../models/Room.js';
import ExamSchedule from '../models/ExamSchedule.js';
import Student from '../models/Student.js';
import SeatAllocation from '../models/SeatAllocation.js';
import FacultyAllocation from '../models/FacultyAllocation.js';
import Attendance from '../models/Attendance.js';
import ExamAlert from '../models/ExamAlert.js';
import RoomSwap from '../models/RoomSwap.js';
import { Student as StudentLogin, Invigilator as InvigilatorLogin, Admin as AdminLogin } from '../models/index.js';
import { planMixedSeating, seatLabel } from './mixedSeating.js';

export const DEMO_PASSWORD = 'pass123';
const DAY_MS = 86400000;

const ROOMS = [
  { room_no: 'G001', floor_no: 0, block: 'CV Raman Bhavan', capacity: 20, room_type: 'classroom' },
  { room_no: 'A101', floor_no: 1, block: 'Bill Gates Bhavan', capacity: 30, room_type: 'classroom' },
  { room_no: 'A102', floor_no: 1, block: 'Bill Gates Bhavan', capacity: 30, room_type: 'classroom' },
  { room_no: 'L201', floor_no: 2, block: 'Vishveshwaraya Bhavan', capacity: 24, room_type: 'lab' },
  { room_no: 'DH1', floor_no: 2, block: 'Vishveshwaraya Bhavan', capacity: 40, room_type: 'drawinghall' },
];

const FACULTY = {
  FAC001: { facultyName: 'Dr. John Smith', designation: 'faculty' },
  FAC002: { facultyName: 'Prof. Jane Doe', designation: 'faculty' },
  FAC003: { facultyName: 'Dr. Priya Raman', designation: 'faculty' },
  LAB001: { facultyName: 'Mr. Mike Johnson', designation: 'lab technician' },
};

// day = days after today. Exams sharing a day and session are seated together
// (mixed seating). Each session lists its invigilators in room order.
const SESSIONS = [
  {
    day: 0, time: 'FN', invigilators: ['FAC001', 'FAC002'],
    exams: [
      { subject: 'Operating Systems', subjectCode: 'CS301', department: 'CSE', regNos: ['22A91A0501-0505', '22A91A0531-0543'] },
      { subject: 'Signals and Systems', subjectCode: 'EC301', department: 'ECE', regNos: ['22A91A0401-0416'] },
    ],
  },
  {
    day: 0, time: 'AN', invigilators: ['FAC001'],
    exams: [{ subject: 'Database Systems', subjectCode: 'CS302', department: 'CSE', regNos: ['22A91A0510-0512', '22A91A0544-0552'] }],
  },
  {
    day: 1, time: 'FN', invigilators: ['FAC001'],
    exams: [{ subject: 'Computer Networks', subjectCode: 'CS303', department: 'CSE', regNos: ['22A91A0520-0521', '22A91A0553-0560'] }],
  },
  {
    day: 2, time: 'FN', invigilators: ['FAC002'],
    exams: [{ subject: 'Digital Electronics', subjectCode: 'EC302', department: 'ECE', regNos: ['22A91A0417-0426'] }],
  },
];

// Logins listed in the README. Students log in with the upper-case register number.
// All demo logins can view but change nothing (readOnly).
export const DEMO_ADMIN_ID = 'demo-admin';
const LOGINS = {
  admin: [[DEMO_ADMIN_ID, 'Demo Admin']],
  student: [['22A91A0501', 'Aarav Sharma'], ['22A91A0510', 'Arjun Das']],
  invigilator: ['FAC001', 'FAC002', 'FAC003', 'LAB001'].map((id) => [id, FACULTY[id].facultyName]),
};

// Names for the register numbers; the first ones match samples/students.xlsx.
const NAMED = {
  '22a91a0501': 'Aarav Sharma', '22a91a0502': 'Priya Nair', '22a91a0503': 'Rohan Verma',
  '22a91a0504': 'Sneha Reddy', '22a91a0505': 'Kiran Rao', '22a91a0510': 'Arjun Das',
  '22a91a0511': 'Meera Pillai', '22a91a0512': 'Vikram Singh', '22a91a0520': 'Anjali Menon',
  '22a91a0521': 'Rahul Gupta',
};
const FIRST = ['Aditi', 'Rahul', 'Kavya', 'Nikhil', 'Divya', 'Sai', 'Harini', 'Varun', 'Pooja', 'Karthik',
  'Lakshmi', 'Manoj', 'Swathi', 'Teja', 'Ananya', 'Ravi', 'Bhavana', 'Suresh', 'Keerthi', 'Ajay'];
const LAST = ['Reddy', 'Naidu', 'Rao', 'Sharma', 'Varma', 'Kumar', 'Iyer', 'Menon', 'Patel', 'Das'];

const expand = (range) => {
  const [first, lastSuffix] = range.split('-');
  if (!lastSuffix) return [first.toLowerCase()];
  const prefix = first.slice(0, -lastSuffix.length);
  const out = [];
  for (let n = Number(first.slice(-lastSuffix.length)); n <= Number(lastSuffix); n++) {
    out.push(`${prefix}${String(n).padStart(lastSuffix.length, '0')}`.toLowerCase());
  }
  return out;
};
const nameFor = (regNo) => {
  if (NAMED[regNo]) return NAMED[regNo];
  const n = Number(regNo.slice(-3)) + (regNo.includes('a04') ? 7 : 0);
  return `${FIRST[n % FIRST.length]} ${LAST[Math.floor(n / FIRST.length) % LAST.length]}`;
};

/** Today's date (yyyy-mm-dd) in the given time zone. */
export function todayIn(timeZone = 'Asia/Kolkata') {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export const DEMO_SUBJECT_CODES = SESSIONS.flatMap((s) => s.exams.map((e) => e.subjectCode));

/**
 * Rebuilds the demo exams with day 0 = `today` (yyyy-mm-dd).
 * @returns a short summary of what was created
 */
export async function refreshDemoData(today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today || '')) throw new Error('today must be yyyy-mm-dd');
  const day0 = new Date(`${today}T00:00:00.000Z`);
  const dateOf = (offset) => new Date(day0.getTime() + offset * DAY_MS);

  // 1. Remove the old demo exams and everything attached to them.
  const examKeys = SESSIONS.flatMap((s) => s.exams.map((e) => ({ subjectCode: e.subjectCode, department: e.department, semester: '5' })));
  const oldExams = await ExamSchedule.find({ $or: examKeys }, '_id date time').lean();
  const oldIds = oldExams.map((e) => e._id);
  await Promise.all([
    SeatAllocation.deleteMany({ exam: { $in: oldIds } }),
    FacultyAllocation.deleteMany({ exam: { $in: oldIds } }),
    Attendance.deleteMany({ exam: { $in: oldIds } }),
    ExamAlert.deleteMany({ exam: { $in: oldIds } }),
  ]);
  if (oldExams.length) {
    await RoomSwap.deleteMany({ $or: oldExams.map((e) => ({ examDate: e.date, examTime: e.time })) });
  }
  await ExamSchedule.deleteMany({ _id: { $in: oldIds } });

  // 2. Rooms (kept active, details restored).
  await Room.bulkWrite(ROOMS.map((r) => ({
    updateOne: { filter: { room_no: r.room_no }, update: { $set: { ...r, isActive: true } }, upsert: true },
  })));
  const roomByNo = Object.fromEntries((await Room.find({ room_no: { $in: ROOMS.map((r) => r.room_no) } }).lean()).map((r) => [r.room_no, r]));
  const classrooms = ROOMS.filter((r) => r.room_type === 'classroom')
    .sort((a, b) => a.capacity - b.capacity || a.room_no.localeCompare(b.room_no))
    .map((r) => roomByNo[r.room_no]);

  // 3. Exams, students, seats and invigilator duties, session by session.
  let seatCount = 0;
  let dutyCount = 0;
  let studentCount = 0;
  for (const session of SESSIONS) {
    const date = dateOf(session.day);
    const groups = [];
    for (const e of session.exams) {
      const exam = await ExamSchedule.create({
        date, time: session.time, subject: e.subject, subjectCode: e.subjectCode,
        department: e.department, semester: '5', type: 'regular',
      });
      const regNos = e.regNos.flatMap(expand).sort();
      await Student.bulkWrite(regNos.map((regNo) => ({
        updateOne: {
          filter: { regNo },
          update: {
            $set: {
              name: nameFor(regNo), department: e.department, semester: '5', email: `${regNo}@example.com`,
              examDate: date, subject: e.subject, subjectCode: e.subjectCode, type: 'regular', isActive: true,
            },
          },
          upsert: true,
        },
      })));
      const students = await Student.find({ regNo: { $in: regNos } }, '_id regNo').sort({ regNo: 1 }).lean();
      studentCount += students.length;
      groups.push({ key: String(exam._id), exam, students: students.map((s) => s._id) });
    }

    // One exam: fill seats in order. Several: mixed seating keeps papers apart.
    let seats;
    if (groups.length === 1) {
      seats = [];
      let i = 0;
      for (const room of classrooms) {
        for (let n = 0; n < room.capacity && i < groups[0].students.length; n++, i++) {
          seats.push({ student: groups[0].students[i], group: groups[0].key, room: room._id, seatNumber: seatLabel(n) });
        }
      }
    } else {
      groups.sort((a, b) => b.students.length - a.students.length);
      seats = planMixedSeating(groups, classrooms).seats;
    }
    await SeatAllocation.insertMany(seats.map((s) => ({
      student: s.student, exam: s.group, room: s.room, seatNumber: s.seatNumber,
    })));
    seatCount += seats.length;

    // One invigilator per room in use, recorded against the room's first exam.
    const roomsUsed = [...new Set(seats.map((s) => String(s.room)))];
    const duties = roomsUsed.map((roomId, i) => {
      const facultyId = session.invigilators[i % session.invigilators.length];
      return {
        facultyId, ...FACULTY[facultyId], role: 'invigilator', email: `${facultyId.toLowerCase()}@example.com`,
        exam: seats.find((s) => String(s.room) === roomId).group, room: roomId,
      };
    });
    await FacultyAllocation.insertMany(duties);
    dutyCount += duties.length;
  }

  // 4. Demo logins, password reset each time.
  const hashed = await bcrypt.hash(DEMO_PASSWORD, 10);
  for (const [Model, role, list] of [
    [StudentLogin, 'student', LOGINS.student],
    [InvigilatorLogin, 'invigilator', LOGINS.invigilator],
    [AdminLogin, 'admin', LOGINS.admin],
  ]) {
    await Model.bulkWrite(list.map(([userId, name]) => ({
      updateOne: {
        filter: { userId },
        update: { $set: { userId, name, role, password: hashed, demo: true, readOnly: true } },
        upsert: true,
      },
    })));
  }

  return {
    today,
    exams: DEMO_SUBJECT_CODES.length,
    students: studentCount,
    seats: seatCount,
    invigilatorDuties: dutyCount,
    removedOldExams: oldIds.length,
  };
}
