import mongoose from 'mongoose';
import Attendance from '../models/Attendance.js';
import Registration from '../models/Registration.js';
import SeatAllocation from '../models/SeatAllocation.js';
import Student from '../models/Student.js';
import { runInTransaction } from '../utils/transaction.js';

// Admin: the students registered for ?examId=. Student: their own exams.
export const getRegistrations = async (req, res) => {
  try {
    if (req.user.role === 'student') {
      const me = await Student.findOne({ regNo: String(req.user.userId || '').trim().toLowerCase() }, '_id').lean();
      if (!me) return res.json([]);
      const mine = await Registration.find({ student: me._id }, 'exam').populate('exam').lean();
      return res.json(mine
        .filter((r) => r.exam && r.exam.isActive !== false)
        .sort((a, b) => a.exam.date - b.exam.date || b.exam.time.localeCompare(a.exam.time))); // FN before AN
    }

    const { examId } = req.query;
    if (!mongoose.isValidObjectId(examId)) return res.status(400).json({ message: 'A valid examId is required' });
    const list = await Registration.find({ exam: examId }, 'exam student')
      .populate('student', 'name regNo department semester isActive')
      .lean();
    res.json(list
      .filter((r) => r.student && r.student.isActive !== false)
      .sort((a, b) => a.student.regNo.localeCompare(b.student.regNo)));
  } catch (error) {
    console.error('Error fetching registrations:', error);
    res.status(500).json({ message: 'Could not load registrations' });
  }
};

// Removes a student from an exam, together with their seat in it.
export const deleteRegistration = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid registration' });
    const registration = await Registration.findById(id).lean();
    if (!registration) return res.status(404).json({ message: 'Registration not found' });

    const { student, exam } = registration;
    if (await Attendance.exists({ student, exam })) {
      return res.status(409).json({ message: 'Attendance is already recorded for this student, so the registration must stay' });
    }
    await runInTransaction(async (opts) => {
      await SeatAllocation.deleteMany({ student, exam }, opts);
      await Registration.deleteOne({ _id: id }, opts);
    });
    res.json({ message: 'Registration removed' });
  } catch (error) {
    console.error('Error removing registration:', error);
    res.status(500).json({ message: 'Could not remove the registration' });
  }
};
