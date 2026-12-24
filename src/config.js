// App branding. The organisation name is optional: set VITE_ORG_NAME in .env
// (e.g. "Example University") to show it under the app name; leave it empty for none.
export const APP_NAME = 'ExamGrid';
export const ORG_NAME = (import.meta.env.VITE_ORG_NAME || '').trim();
export const ORG_SUBTITLE = ORG_NAME ? `${ORG_NAME} Examination Cell` : 'Smart seat allocation & exam-cell control';

// Public demo: set VITE_DEMO_MODE=true to show one-click demo logins on the
// landing and login pages. The backend's daily demo refresh creates these
// accounts (see docs/SETUP.md, "Daily demo refresh"); the demo admin is view-only.
export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';
export const DEMO_PASSWORD = 'pass123';
// "preview" is shown while the demo opens, "guide" at the top of the dashboard.
export const DEMO_LOGINS = [
  {
    role: 'admin', userId: 'demo-admin', label: 'Admin', note: 'view only',
    preview: 'See how an exam cell runs exams, rooms and seating.',
    guide: 'You are the exam cell. Open any page from the menu: an exam is already chosen for you.',
  },
  {
    role: 'invigilator', userId: 'FAC001', label: 'Invigilator', note: 'seat chart',
    preview: 'See the seat chart and attendance of an exam room.',
    guide: 'You are the teacher in charge of an exam room. Scroll down to see your room, its seats and the attendance.',
  },
  {
    role: 'student', userId: 'CS24001', label: 'Student', note: 'hall ticket',
    preview: 'See your exam, room and seat, and download the hall ticket.',
    guide: 'You are a student. Your exams, rooms and seats are below, and you can download the hall ticket.',
  },
];
