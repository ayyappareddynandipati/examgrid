import mongoose from 'mongoose';
import FacultyAllocation from '../models/FacultyAllocation.js';
import ExamSchedule from '../models/ExamSchedule.js';
import Room from '../models/Room.js';
import { Invigilator } from '../models/index.js';
import { sendMail, EMAIL_ENABLED, EMAIL_OFF_MESSAGE } from '../utils/sendmail.js';
import { facultyAllocationEmailTemplate } from '../utils/emailtemplates/templates.js';
import { sessionKey } from '../utils/registrations.js';
import { InputError, sendError } from '../utils/sendError.js';
import { runInTransaction } from '../utils/transaction.js';


export const getAllFacultyAllocations = async (req, res) => {
  try {
    const filter = {};

    if (req.query.examId) {
      filter.exam = req.query.examId;
    }
    if (req.query.facultyId) {
      filter.facultyId = String(req.query.facultyId);
    }
    // An invigilator only ever gets their own duties.
    if (req.user.role !== 'admin') filter.facultyId = String(req.user.userId);

    const allocations = await FacultyAllocation.find(filter)
      .populate('exam')
      .populate('room')
      .sort({ 'exam.date': 1, 'exam.time': 1 });

    res.json(allocations);
  } catch (error) {
    console.error('Error fetching faculty allocations:', error);
    sendError(res, error);
  }
};

export const getFacultyAllocationById = async (req, res) => {
  try {
    const allocation = await FacultyAllocation.findById(req.params.id)
      .populate('exam')
      .populate('room');

    const mayRead = req.user.role === 'admin' || allocation?.facultyId === String(req.user.userId);
    if (!allocation || !mayRead) {
      return res.status(404).json({ message: 'Faculty allocation not found' });
    }

    res.json(allocation);
  } catch (error) {
    console.error('Error fetching faculty allocation by ID:', error);
    sendError(res, error);
  }
};

export const createFacultyAllocation = async (req, res) => {
  try {
    
    const { facultyName, facultyId, role, exam,email, room, designation } = req.body;
    
    if (!facultyName || !facultyId || !role || !exam || !room|| !email) {
      return res.status(400).json({ 
        message: 'Missing required fields: facultyName, facultyId, email, role, exam, room'
      });
    }


    const existingAllocation = await FacultyAllocation.findOne({
      facultyId: facultyId,
      exam: exam
    });

    if (existingAllocation) {
      return res.status(400).json({ 
        message: `Faculty ${facultyName} is already allocated for this exam` 
      });
    }

    const allocation = new FacultyAllocation({
      facultyName,
      facultyId,
      role,
      exam,
      room,
      email,
      designation: designation || 'faculty'
    });

    const saved = await allocation.save();
    
    const populated = await FacultyAllocation.findById(saved._id)
      .populate('exam')
      .populate('room');
      
    res.status(201).json(populated);
  } catch (error) {
    console.error('Error creating faculty allocation:', error);
    
    if (error.code === 11000) {
      return res.status(400).json({ 
        message: 'This faculty member is already allocated for this exam' 
      });
    }
    
    sendError(res, error);
  }
};

export const updateFacultyAllocation = async (req, res) => {
  try {
    const updated = await FacultyAllocation.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    )
      .populate('exam')
      .populate('room');

    if (!updated) {
      return res.status(404).json({ message: 'Faculty allocation not found' });
    }

    res.json(updated);
  } catch (error) {
    console.error('Error updating faculty allocation:', error);
    sendError(res, error);
  }
};

export const deleteFacultyAllocation = async (req, res) => {
  try {
    const deleted = await FacultyAllocation.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: 'Faculty allocation not found' });
    }
    res.json({ message: 'Faculty allocation deleted successfully' });
  } catch (error) {
    console.error('Error deleting faculty allocation:', error);
    sendError(res, error);
  }
};

/**
 * Staff who can be given duties: everyone with an invigilator login. The login
 * has no email, and older ones have no designation, so both can come from the
 * person's latest duty. Without a duty, an ID like LAB001 means a lab technician.
 */
const designationFromId = (userId) => (/^LAB\d/i.test(userId) ? 'lab technician' : 'faculty');

export const getStaff = async (req, res) => {
  try {
    const [logins, duties] = await Promise.all([
      Invigilator.find({}, 'userId name designation').sort({ userId: 1 }).lean(),
      FacultyAllocation.find({}, 'facultyId designation email').sort({ createdAt: 1 }).lean(),
    ]);
    const latestDuty = new Map(duties.map((duty) => [duty.facultyId, duty]));
    res.json(logins.map(({ userId, name, designation }) => {
      const duty = latestDuty.get(userId);
      return {
        facultyId: userId,
        facultyName: name,
        designation: (designation ?? duty?.designation ?? designationFromId(userId)).toLowerCase(),
        email: duty?.email ?? '',
      };
    }));
  } catch (error) {
    console.error('Error fetching staff:', error);
    sendError(res, error);
  }
};

const isId = (value) => typeof value === 'string' && mongoose.isValidObjectId(value);

/**
 * Replaces all duties of the given exams, which must share one session. Every
 * duty is checked first, then the change is saved completely or not at all, so
 * a problem never leaves the exams without the duties they had.
 */
export const replaceFacultyAllocations = async (req, res) => {
  try {
    const { examIds, duties } = req.body;
    if (!Array.isArray(examIds) || !examIds.length || !examIds.every(isId)) throw new InputError('Choose the exams first');
    if (!Array.isArray(duties) || !duties.length) throw new InputError('There are no duties to save');

    const wanted = new Set(examIds);
    const rows = duties.map((duty) => {
      if (!wanted.has(duty?.exam) || !isId(duty.room)) throw new InputError('Every duty needs a room and one of the chosen exams');
      return new FacultyAllocation({
        facultyName: duty.facultyName, facultyId: duty.facultyId, designation: duty.designation,
        role: duty.role, email: duty.email, exam: duty.exam, room: duty.room,
      });
    });
    await Promise.all(rows.map((row) => row.validate()));

    const staffIds = rows.map((row) => row.facultyId);
    const twice = staffIds.find((id, i) => staffIds.indexOf(id) !== i);
    if (twice) throw new InputError(`${twice} is in the list twice. One person can take one room in a session.`);

    const roomIds = [...new Set(rows.map((row) => String(row.room)))];
    const [exams, roomCount] = await Promise.all([
      ExamSchedule.find({ _id: { $in: examIds }, isActive: { $ne: false } }).lean(),
      Room.countDocuments({ _id: { $in: roomIds }, isActive: { $ne: false } }),
    ]);
    if (exams.length !== wanted.size) return res.status(404).json({ message: 'Exam not found' });
    if (roomCount !== roomIds.length) return res.status(404).json({ message: 'Room not found' });
    if (new Set(exams.map(sessionKey)).size > 1) throw new InputError('Choose exams of one date and session');

    // Someone may already be on duty for another exam of the same session.
    const session = sessionKey(exams[0]);
    const others = await FacultyAllocation.find({ facultyId: { $in: staffIds }, exam: { $nin: examIds } })
      .populate('exam', 'date time subjectCode').lean();
    const busy = others.find((duty) => duty.exam && sessionKey(duty.exam) === session);
    if (busy) {
      return res.status(409).json({ message: `${busy.facultyName} (${busy.facultyId}) is already on duty for ${busy.exam.subjectCode} in this session` });
    }

    await runInTransaction(async (opts) => {
      await FacultyAllocation.deleteMany({ exam: { $in: examIds } }, opts);
      await FacultyAllocation.insertMany(rows, opts);
    });
    res.json({ message: `Saved ${rows.length} duties`, saved: rows.length });
  } catch (error) {
    console.error('Error replacing faculty allocations:', error);
    sendError(res, error);
  }
};

export const notifyAllocatedFaculties = async (req, res) => {
  // EMAIL SENDING IS TURNED OFF – see utils/sendmail.js
  if (!EMAIL_ENABLED) return res.status(503).json({ message: EMAIL_OFF_MESSAGE });
  try {
    const { examId } = req.body;
    if (!examId) {
      return res.status(400).json({ message: 'examId is required' });
    }

   
    const allocations = await FacultyAllocation.find({ exam: examId })
      .populate('exam')
      .populate('room');

    if (!allocations.length) {
      return res.status(404).json({ message: 'No faculty allocations found for this exam' });
    }

    const results = [];
    const errors = [];

    for (const alloc of allocations) {
      try {
       
        if (!alloc.email) {
          errors.push({ facultyId: alloc.facultyId, error: 'Email not found' });
          continue;
        }

      
        const roomNo = alloc.room?.room_no || 'N/A';

        const formattedDate = alloc.exam.date.toLocaleDateString();

        const html = facultyAllocationEmailTemplate({
          name: alloc.facultyName,
          roomNo,
          date: formattedDate,
          time: alloc.exam.time,
          designation: alloc.designation || 'Faculty'
        });

        await sendMail({
          to: alloc.email,
          subject: 'Exam Duty Notification',
          html
        });

        results.push({ facultyId: alloc.facultyId, status: 'sent' });
      } catch (err) {
        errors.push({ facultyId: alloc.facultyId, error: err.message });
      }
    }

    return res.json({
      message: `Emails sent: ${results.length}, failed: ${errors.length}`,
      success: results,
      failed: errors
    });
  } catch (error) {
    console.error('Error sending faculty notifications:', error);
    return sendError(res, error);
  }
};
