import express from 'express';
import {
  getInvigilatorData,
  markAttendance,
  reportMalpractice,
  getAttendanceReport,
  debugFacultyAllocations
} from '../controllers/attendanceController.js';
import { scanHallTicket } from '../controllers/hallTicketController.js';
import { authorize, selfOrAdmin } from '../middleware/auth.js';

// Mounted behind authenticate + authorize('invigilator', 'admin') in server.js.
// selfOrAdmin stops an invigilator from acting as another faculty member.
const router = express.Router();

router.get('/invigilator/:facultyId', selfOrAdmin, getInvigilatorData);
router.post('/scan', authorize('invigilator'), scanHallTicket);
router.post('/mark-attendance', selfOrAdmin, markAttendance);
router.post('/report-malpractice', selfOrAdmin, reportMalpractice);
router.get('/report/:facultyId', selfOrAdmin, getAttendanceReport);
router.get('/debug/:facultyId', authorize('admin'), debugFacultyAllocations);

export default router;