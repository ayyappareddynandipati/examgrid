import express from 'express';
import {
  login,
  addUser,
  changePassword,
  initAdmin,
  logout,
  addMultipleUsers,
  exportUsers
} from '../controllers/authController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = express.Router();
const admin = [authenticate, authorize('admin')];

// Public routes
router.post('/login', login);
router.get('/init-admin', initAdmin); // only creates admin/admin when no admin exists
router.post('/change-password', changePassword); // requires the current password
router.post('/logout', logout);

// Admin only
router.post('/add', ...admin, addUser);
router.post('/add-multiple', ...admin, addMultipleUsers);
router.get('/export-users', ...admin, exportUsers);



export default router;
