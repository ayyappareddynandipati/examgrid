// App branding. The organisation name is optional: set VITE_ORG_NAME in .env
// (e.g. "Aditya University") to show it under the app name; leave it empty for none.
export const APP_NAME = 'ExamGrid';
export const ORG_NAME = (import.meta.env.VITE_ORG_NAME || '').trim();
export const ORG_SUBTITLE = ORG_NAME ? `${ORG_NAME} Examination Cell` : 'Exam cell management';
