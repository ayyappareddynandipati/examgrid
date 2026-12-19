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

export const currentSession = () => (new Date().getHours() < 14 ? 'FN' : 'AN');

export const timeAgo = (value) => {
  const mins = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  return `${Math.floor(mins / 60)} h ${mins % 60} min ago`;
};
