// Shared rules for exam registrations: which exam an uploaded row means, who
// writes an exam, and who has two exams at the same time.
import ExamSchedule from '../models/ExamSchedule.js';
import Registration from '../models/Registration.js';
import { toUtcDay } from './dates.js';

const DAY_MS = 86400000;
const upper = (value) => String(value ?? '').trim().toUpperCase();
const dayText = (value) => toUtcDay(value)?.toISOString().slice(0, 10) ?? '';

/** Identifies a session, e.g. "2026-12-21 FN". A student can sit one exam per session. */
export const sessionKey = (exam) => `${dayText(exam.date)} ${exam.time}`;

/**
 * Finds the exam a student row refers to: same department, semester and day,
 * and the same subject code (or subject name when the row has no code).
 * @returns {{ exam: object } | { error: string }}
 */
export function matchExam(exams, row) {
  const day = dayText(row.examDate);
  const paper = upper(row.subjectCode) || upper(row.subject);
  if (!day || !paper) return { error: 'A readable examDate and a subjectCode or subject are needed to register for an exam' };

  const time = upper(row.time);
  const matches = exams.filter((e) =>
    dayText(e.date) === day
    && upper(e.department) === upper(row.department)
    && upper(e.semester) === upper(row.semester)
    && upper(row.subjectCode ? e.subjectCode : e.subject) === paper
    && (!time || e.time === time));

  if (matches.length === 1) return { exam: matches[0] };
  if (matches.length > 1) return { error: `${paper} on ${day} is held more than once; add a time column with FN or AN` };
  return { error: `No exam ${paper} for ${upper(row.department)} semester ${row.semester} on ${day}${time ? ` ${time}` : ''}; add it on the Exam schedules page first` };
}

/** Active students registered for the exam, in register number order. */
export async function studentsFor(examId) {
  const registrations = await Registration.find({ exam: examId }).populate('student').lean();
  return registrations
    .map((r) => r.student)
    .filter((student) => student && student.isActive !== false)
    .sort((a, b) => a.regNo.localeCompare(b.regNo));
}

/**
 * Explains which students of these exams (all in one session) have another exam
 * in that same session, or returns null when nobody does. Uploads refuse such
 * clashes, but moving an exam to another date or session can still create one.
 */
export async function describeClashes(exams) {
  const day = toUtcDay(exams[0].date);
  const inSession = await ExamSchedule.find({
    date: { $gte: day, $lt: new Date(day.getTime() + DAY_MS) },
    time: exams[0].time,
    isActive: { $ne: false },
  }).lean();
  const codeById = new Map([...inSession, ...exams].map((e) => [String(e._id), e.subjectCode]));
  const wanted = new Set(exams.map((e) => String(e._id)));

  const byStudent = new Map();
  for (const r of await Registration.find({ exam: { $in: [...codeById.keys()] } }).populate('student', 'regNo isActive').lean()) {
    if (!r.student || r.student.isActive === false) continue;
    const entry = byStudent.get(r.student.regNo) ?? [];
    entry.push(String(r.exam));
    byStudent.set(r.student.regNo, entry);
  }

  const clashes = [...byStudent]
    .filter(([, ids]) => ids.length > 1 && ids.some((id) => wanted.has(id)))
    .map(([regNo, ids]) => `${regNo.toUpperCase()} (${ids.map((id) => codeById.get(id)).sort().join(', ')})`);
  if (clashes.length === 0) return null;

  const shown = clashes.slice(0, 5).join(', ');
  const more = clashes.length > 5 ? ` and ${clashes.length - 5} more` : '';
  return `Some students have two exams in this session: ${shown}${more}. Remove one registration or move an exam.`;
}
