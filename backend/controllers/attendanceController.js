import mongoose from 'mongoose';
import Attendance from '../models/Attendance.js';
import SeatAllocation from '../models/SeatAllocation.js';
import ExamSchedule from '../models/ExamSchedule.js';
import FacultyAllocation from '../models/FacultyAllocation.js';
import { findMarkingDuty } from '../utils/duty.js';

// What an invigilator needs to know about a student (no email).
const STUDENT_FIELDS = 'name regNo department semester';
const isId = (value) => typeof value === 'string' && mongoose.isValidObjectId(value);

// Finds the exam and checks that this user may mark the student in it. The admin
// may do so at any time; an invigilator only in their own room on the exam day.
// Sends the error answer and returns null when it is not allowed.
async function allowedToMark(req, res) {
  const { studentId, examId, roomId, facultyId, facultyName } = req.body;
  if (!isId(studentId) || !isId(examId)) {
    res.status(400).json({ message: 'Invalid student or exam' });
    return null;
  }
  const exam = await ExamSchedule.findById(examId);
  if (!exam) {
    res.status(404).json({ message: 'Exam not found' });
    return null;
  }
  if (req.user.role === 'admin') return { exam, room: roomId, invigilator: { facultyId, facultyName } };

  const { duty, error } = await findMarkingDuty(req.user.userId, studentId, exam);
  if (error) {
    res.status(403).json({ message: error });
    return null;
  }
  // Room and name come from the duty, so the request can't claim others.
  return { exam, room: duty.room, invigilator: { facultyId: duty.facultyId, facultyName: duty.facultyName } };
}

export const getInvigilatorData = async (req, res) => {
  try {
    const { facultyId } = req.params;
    const { date, time } = req.query;
    
    
    if (!facultyId) {
      return res.status(400).json({ message: 'Faculty ID is required' });
    }
    

    const currentDate = date ? new Date(date) : new Date();
    const currentTime = time || (new Date().getHours() < 14 ? 'FN' : 'AN');
    
    

    // Every exam in the same date and session: with mixed seating a room holds
    // students of several papers, and the invigilator looks after all of them.
    const dayStart = new Date(`${currentDate.toISOString().split('T')[0]}T00:00:00.000Z`);

    // Lookups that do not need each other run together: each trip to the database takes time.
    const [allFacultyAllocations, sessionExams] = await Promise.all([
      FacultyAllocation.find({ facultyId })
        .populate('exam')
        .populate('room')
        .populate('previousRoom', 'room_no block floor_no'),
      ExamSchedule.find({
        date: { $gte: dayStart, $lt: new Date(dayStart.getTime() + 86400000) },
        time: currentTime
      }, '_id').lean(),
    ]);
    const sessionExamIds = sessionExams.map(e => e._id);

    const matchingAllocations = allFacultyAllocations.filter(allocation => {
      if (!allocation.exam) return false;
      
      const examDate = new Date(allocation.exam.date);
      const searchDate = new Date(currentDate);
      

      const examDateStr = examDate.toISOString().split('T')[0];
      const searchDateStr = searchDate.toISOString().split('T')[0];
      
      
      return examDateStr === searchDateStr && allocation.exam.time === currentTime;
    });
    
    
    if (matchingAllocations.length === 0) {
    
      
      return res.status(404).json({ 
        message: 'No room allocation found for this faculty on the specified date and time',
        date: currentDate.toDateString(),
        time: currentTime,
        facultyId: facultyId,
        debug: {
          totalAllocations: allFacultyAllocations.length,
          searchCriteria: {
            facultyId,
            date: currentDate.toISOString().split('T')[0],
            time: currentTime
          },
          availableAllocations: allFacultyAllocations.map(a => ({
            subject: a.exam?.subject,
            date: a.exam?.date ? new Date(a.exam.date).toISOString().split('T')[0] : 'No date',
            time: a.exam?.time,
            room: a.room?.room_no
          }))
        }
      });
    }
    
    
    const facultyAllocation = matchingAllocations[0];
    
    
    
    const inThisRoom = { exam: { $in: sessionExamIds }, room: facultyAllocation.room._id };
    const [seats, attendanceRecords] = await Promise.all([
      SeatAllocation.find(inThisRoom).populate('student', STUDENT_FIELDS).populate('exam'),
      // Whoever marked them: two invigilators in one room see the same marks.
      Attendance.find(inThisRoom),
    ]);
    // A1, A2, ... A10, B1 (natural order, not A1, A10, A2)
    const seatAllocations = seats
      .sort((a, b) => a.seatNumber.localeCompare(b.seatNumber, undefined, { numeric: true }));

    const attendanceMap = {};
    attendanceRecords.forEach(record => {
      attendanceMap[record.student.toString()] = record;
    });
    
    const studentsWithAttendance = seatAllocations.map(allocation => ({
      _id: allocation._id,
      student: allocation.student,
      seatNumber: allocation.seatNumber,
      // Each student's own paper (rooms can be shared by several exams).
      exam: allocation.exam ? {
        _id: allocation.exam._id,
        subject: allocation.exam.subject,
        subjectCode: allocation.exam.subjectCode
      } : null,
      attendance: attendanceMap[allocation.student._id.toString()] || {
        status: 'not_marked', // only sent to the page, never stored
        malpractice: { reported: false, description: '' }
      }
    }));
    
    const responseData = {
      facultyInfo: {
        facultyId: facultyAllocation.facultyId,
        facultyName: facultyAllocation.facultyName,
        role: facultyAllocation.role
      },
      examInfo: facultyAllocation.exam,
      // All papers written in this room in this session.
      papers: [...new Map(seatAllocations.filter(a => a.exam).map(a => [String(a.exam._id), {
        _id: a.exam._id, subject: a.exam.subject, subjectCode: a.exam.subjectCode,
        count: seatAllocations.filter(x => String(x.exam?._id) === String(a.exam._id)).length
      }])).values()],
      roomInfo: facultyAllocation.room,
      // Set when the exam cell moved this exam to another room on the day.
      roomChange: facultyAllocation.previousRoom ? {
        from: facultyAllocation.previousRoom,
        at: facultyAllocation.roomChangedAt,
        reason: facultyAllocation.roomChangeReason
      } : null,
      students: studentsWithAttendance,
      summary: {
        totalStudents: studentsWithAttendance.length,
        presentCount: studentsWithAttendance.filter(s => s.attendance.status === 'present').length,
        absentCount: studentsWithAttendance.filter(s => s.attendance.status === 'absent').length,
        notMarkedCount: studentsWithAttendance.filter(s => s.attendance.status === 'not_marked').length,
        malpracticeCount: studentsWithAttendance.filter(s => s.attendance.malpractice?.reported).length
      },
      currentDate: currentDate.toDateString(),
      currentTime: currentTime
    };
    
    
    res.json(responseData);
  } catch (error) {
    console.error('Error fetching invigilator data:', error);
    res.status(500).json({ 
      message: 'Error fetching invigilator data', 
      error: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
};

export const markAttendance = async (req, res) => {
  try {
    const { studentId, examId, roomId, status, facultyId, facultyName } = req.body;
    
    
    if (!studentId || !examId || !roomId || !status || !facultyId || !facultyName) {
      return res.status(400).json({ message: 'All fields are required' });
    }
    
    const allowed = await allowedToMark(req, res);
    if (!allowed) return;
    const { exam, room, invigilator } = allowed;

    const attendanceData = {
      student: studentId,
      exam: examId,
      room,
      invigilator,
      status: status,
      examDate: exam.date,
      examTime: exam.time,
      markedAt: new Date()
    };
    
    const attendance = await Attendance.findOneAndUpdate(
      { student: studentId, exam: examId },
      attendanceData,
      { upsert: true, new: true, runValidators: true }
    );
    
    
    res.json({
      message: 'Attendance marked successfully',
      attendance: attendance
    });
  } catch (error) {
    console.error('Error marking attendance:', error);
    res.status(500).json({ 
      message: 'Error marking attendance', 
      error: error.message 
    });
  }
};

export const reportMalpractice = async (req, res) => {
  try {
    const { studentId, examId, description, facultyId, facultyName } = req.body;
    
    
    if (!studentId || !examId || !description || !facultyId || !facultyName) {
      return res.status(400).json({ message: 'All fields are required' });
    }
    
    const allowed = await allowedToMark(req, res);
    if (!allowed) return;
    const { exam, room, invigilator } = allowed;

    let attendance = await Attendance.findOne({ student: studentId, exam: examId });
    
    if (!attendance) {

      attendance = new Attendance({
        student: studentId,
        exam: examId,
        room,
        invigilator,
        status: 'present',
        examDate: exam.date,
        examTime: exam.time,
        malpractice: {
          reported: true,
          description: description,
          reportedAt: new Date()
        }
      });
    } else {
     
      attendance.malpractice = {
        reported: true,
        description: description,
        reportedAt: new Date()
      };
      attendance.invigilator = invigilator;
    }
    
    await attendance.save();
    
    
    res.json({
      message: 'Malpractice reported successfully',
      attendance: attendance
    });
  } catch (error) {
    console.error('Error reporting malpractice:', error);
    res.status(500).json({ 
      message: 'Error reporting malpractice', 
      error: error.message 
    });
  }
};

export const getAttendanceReport = async (req, res) => {
  try {
    const { facultyId } = req.params;
    const { date, time, examId } = req.query;
    
    let query = { 'invigilator.facultyId': facultyId };
    
    if (examId) {
      query.exam = examId;
    }
    
    if (date && time) {
      const queryDate = new Date(date);
      query.examDate = {
        $gte: new Date(queryDate.getFullYear(), queryDate.getMonth(), queryDate.getDate()),
        $lt: new Date(queryDate.getFullYear(), queryDate.getMonth(), queryDate.getDate() + 1)
      };
      query.examTime = time;
    }
    
    const attendanceRecords = await Attendance.find(query)
      .populate('student', STUDENT_FIELDS)
      .populate('exam')
      .populate('room')
      .sort({ examDate: -1, examTime: 1, 'student.regNo': 1 });
    
    res.json(attendanceRecords);
  } catch (error) {
    console.error('Error fetching attendance report:', error);
    res.status(500).json({ 
      message: 'Error fetching attendance report', 
      error: error.message 
    });
  }
};


export const debugFacultyAllocations = async (req, res) => {
  try {
    const { facultyId } = req.params;
    
    const allAllocations = await FacultyAllocation.find({ facultyId })
      .populate('exam')
      .populate('room');
    
    
    const allExams = await ExamSchedule.find({ isActive: { $ne: false } });
    

    const allSeatAllocations = await SeatAllocation.find()
      .populate('exam')
      .populate('room')
      .populate('student');
    
    res.json({
      facultyId,
      totalAllocations: allAllocations.length,
      allocations: allAllocations.map(a => ({
        id: a._id,
        facultyName: a.facultyName,
        role: a.role,
        exam: a.exam ? {
          id: a.exam._id,
          subject: a.exam.subject,
          subjectCode: a.exam.subjectCode,
          date: a.exam.date,
          time: a.exam.time,
          department: a.exam.department,
          semester: a.exam.semester
        } : null,
        room: a.room ? {
          id: a.room._id,
          room_no: a.room.room_no,
          block: a.room.block,
          floor_no: a.room.floor_no,
          capacity: a.room.capacity
        } : null
      })),
      totalExams: allExams.length,
      exams: allExams.slice(0, 10), 
      totalSeatAllocations: allSeatAllocations.length,
      seatAllocations: allSeatAllocations.slice(0, 10) 
    });
  } catch (error) {
    console.error('Error in debug endpoint:', error);
    res.status(500).json({ 
      message: 'Error fetching debug data', 
      error: error.message 
    });
  }
};