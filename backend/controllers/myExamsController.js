import Registration from '../models/Registration.js';
import SeatAllocation from '../models/SeatAllocation.js';
import Student from '../models/Student.js';
import { withInvigilatorName } from '../utils/duty.js';

// Everything the student dashboard shows, in one request. Several requests at
// once can each wait for their own sleeping server on Vercel.
export const getMyExams = async (req, res) => {
  try {
    const student = await Student.findOne({
      regNo: String(req.user.userId || '').trim().toLowerCase(),
      isActive: { $ne: false },
    }).lean();
    if (!student) return res.status(404).json({ message: 'No student record found for your login' });

    const [seats, registrations] = await Promise.all([
      SeatAllocation.find({ student: student._id })
        .populate('exam')
        .populate('room')
        .populate('previousRoom', 'room_no block floor_no')
        .lean(),
      Registration.find({ student: student._id }, 'exam').populate('exam').lean(),
    ]);
    res.json({
      student,
      seats: await withInvigilatorName(seats.filter((s) => s.exam && s.room)),
      registrations: registrations.filter((r) => r.exam && r.exam.isActive !== false),
    });
  } catch (error) {
    console.error('Error loading student exams:', error);
    res.status(500).json({ message: 'Could not load your exams' });
  }
};
