// App branding. The organisation name is optional: set VITE_ORG_NAME in .env
// (e.g. "Example University") to show it under the app name; leave it empty for none.
export const APP_NAME = 'ExamGrid';
export const ORG_NAME = (import.meta.env.VITE_ORG_NAME || '').trim();
export const ORG_SUBTITLE = ORG_NAME ? `${ORG_NAME} Examination Cell` : 'Smart seat allocation & exam-cell control';

// Public demo: set VITE_DEMO_MODE=true to show one-click demo logins on the
// landing and login pages. The backend's daily demo refresh creates these
// accounts (see README, "Daily demo refresh"); the demo admin is view-only.
export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';
export const DEMO_PASSWORD = 'pass123';
export const DEMO_LOGINS = [
  { role: 'admin', userId: 'demo-admin', label: 'Admin', note: 'view only' },
  { role: 'invigilator', userId: 'FAC001', label: 'Invigilator', note: 'seat chart' },
  { role: 'student', userId: '22A91A0501', label: 'Student', note: 'hall ticket' },
];
