import express from 'express';
import {
  login,
  addUser,
  changePassword,
  logout,
  addMultipleUsers,
  exportUsers
} from '../controllers/authController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { loginLimit } from '../middleware/loginLimit.js';

const router = express.Router();
const admin = [authenticate, authorize('admin')];

// Public routes
router.post('/login', loginLimit, login);
router.post('/change-password', loginLimit, changePassword); // requires the current password
router.post('/logout', logout);

// Admin only
router.post('/add', ...admin, addUser);
router.post('/add-multiple', ...admin, addMultipleUsers);
router.get('/export-users', ...admin, exportUsers);



export default router;
