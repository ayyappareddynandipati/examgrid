// Shared by the invigilator help panel and the admin Exam day page.
// Keys match ALERT_TYPES in backend/models/ExamAlert.js.
export const ALERT_TYPES = [
  { key: 'answer_sheets', label: 'Need answer sheets' },
  { key: 'unwell', label: 'Student unwell' },
  { key: 'malpractice', label: 'Malpractice' },
  { key: 'question_paper', label: 'Question paper issue' },
  { key: 'relief', label: 'Need relief' },
  { key: 'other', label: 'Other' },
];

export const alertLabel = (key) => ALERT_TYPES.find((t) => t.key === key)?.label ?? key;

export const ALERT_STATUS = {
  open: { label: 'Waiting', className: 'bg-red-50 text-red-800 border-red-200' },
  acknowledged: { label: 'Exam cell is on it', className: 'bg-amber-50 text-amber-900 border-amber-200' },
  resolved: { label: 'Resolved', className: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
};

// Local calendar date as yyyy-mm-dd (not UTC, which is yesterday before 5:30 AM in India).
export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Exam date as dd/mm/yyyy. Exam dates are stored as 00:00 UTC of the exam day.
export const formatDay = (value) => new Date(value).toLocaleDateString('en-GB', { timeZone: 'UTC' });

export const currentSession = () => (new Date().getHours() < 14 ? 'FN' : 'AN');

// Lives in the backend folder because the server uses it too and is deployed without src.
import { attendanceClosed, examStatus } from '../../backend/utils/examStatus.js';

export { attendanceClosed, examStatus };

export const EXAM_STATUS_CLASS = {
  Upcoming: 'bg-blue-50 text-[#1e3a8a] border-blue-200',
  Ongoing: 'bg-amber-50 text-amber-900 border-amber-200',
  Completed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

// The exam to open first: the session running now, else the next one, else the latest past one.
export const pickExam = (exams) => {
  const key = (day, time) => `${day} ${time === 'FN' ? 0 : 1}`;
  const now = key(todayISO(), currentSession());
  const sorted = exams
    .map((exam) => ({ exam, at: key(exam.date.slice(0, 10), exam.time) }))
    .sort((a, b) => a.at.localeCompare(b.at));
  return (sorted.find((item) => item.at >= now) ?? sorted.at(-1))?.exam ?? null;
};

// The latest exam of an earlier day, which has its marks. Without one, the same as pickExam.
export const pickFinishedExam = (exams) =>
  exams
    .filter((exam) => exam.date.slice(0, 10) < todayISO() && examStatus(exam) === 'Completed')
    .sort((a, b) => b.date.localeCompare(a.date) || a.time.localeCompare(b.time))[0] ?? pickExam(exams);

export const timeAgo = (value) => {
  const mins = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  return `${Math.floor(mins / 60)} h ${mins % 60} min ago`;
};
