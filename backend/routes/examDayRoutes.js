import express from 'express';
import {
  getLiveBoard,
  getSwapOptions,
  swapRoom,
  createAlert,
  getMyAlerts,
  updateAlert,
} from '../controllers/examDayController.js';
import { authorize } from '../middleware/auth.js';

// Mounted behind authenticate in server.js.
const router = express.Router();
const admin = authorize('admin');
const staff = authorize('invigilator', 'admin');

router.get('/board', admin, getLiveBoard);
router.get('/swap-options', admin, getSwapOptions);
router.post('/swap', admin, swapRoom);

router.post('/alerts', staff, createAlert);
router.get('/alerts/mine', staff, getMyAlerts);
router.patch('/alerts/:id', admin, updateAlert);

export default router;
