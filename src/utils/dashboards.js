// Page files for each role. App.jsx opens them; the demo role switch loads them early.
export const loadDashboard = {
  admin: () => import('../pages/AdminDashboard'),
  invigilator: () => import('../pages/InvigilatorDashboard'),
  student: () => import('../pages/StudentDashboard'),
};
