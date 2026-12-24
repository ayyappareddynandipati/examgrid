import express from 'express';
import {
  allocateSeats,
  getAllocations,
  deleteAllocation,
  deleteAllocationsByExam,
  checkRoomAvailability,
  notifySeatAllocatedStudents
} from '../controllers/seatAllocationController.js';
import { allocateSession } from '../controllers/mixedSeatingController.js';
import { authenticate, authorize } from '../middleware/auth.js';

// Mounted at /api, so checks go on each route (router.use would also
// catch other /api paths such as /api/health).
const router = express.Router();
const admin = [authenticate, authorize('admin')];

router.post('/allocate-seats', ...admin, allocateSeats);
router.post('/allocate-session', ...admin, allocateSession); // mixed seating for several exams
router.get('/allocations', authenticate, authorize('admin', 'student'), getAllocations); // students get only their own
router.get('/room-availability', ...admin, checkRoomAvailability);
router.delete('/allocations/:id', ...admin, deleteAllocation);
router.delete('/allocations/exam/:examId', ...admin, deleteAllocationsByExam);
router.post('/notify-students', ...admin, notifySeatAllocatedStudents);

export default router;