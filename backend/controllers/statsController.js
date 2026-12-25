import ExamSchedule from '../models/ExamSchedule.js';
import Room from '../models/Room.js';
import Student from '../models/Student.js';
import { sendError } from '../utils/sendError.js';

/** Totals for the admin home page, so it does not download every student to count them. */
export const getStats = async (req, res) => {
  try {
    const [rooms, exams, students] = await Promise.all([
      Room.countDocuments({ isActive: true }),
      ExamSchedule.countDocuments({ isActive: true }),
      Student.countDocuments({ isActive: { $ne: false } }),
    ]);
    res.json({ rooms, exams, students });
  } catch (error) {
    console.error('Error counting records:', error);
    sendError(res, error);
  }
};

/**
 * Opens the database connection before a visitor signs in. The home page calls
 * it without waiting. It returns nothing about the data.
 */
export const warmUp = async (req, res) => {
  try {
    await Room.estimatedDocumentCount();
    res.json({ status: 'OK' });
  } catch (error) {
    console.error('Warm-up failed:', error);
    sendError(res, error);
  }
};
