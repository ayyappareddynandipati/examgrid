import express from 'express';
import { deleteRegistration, getRegistrations } from '../controllers/registrationController.js';

const router = express.Router();

// Registrations are added by the student upload (POST /api/students/bulk).
router.get('/', getRegistrations);
router.delete('/:id', deleteRegistration);

export default router;
