import Attendance from '../models/Attendance.js';
import SeatAllocation from '../models/SeatAllocation.js';
import ExamSchedule from '../models/ExamSchedule.js';
import FacultyAllocation from '../models/FacultyAllocation.js';

export const getInvigilatorData = async (req, res) => {
  try {
    const { facultyId } = req.params;
    const { date, time } = req.query;
    
    console.log('Getting invigilator data for:', { facultyId, date, time });
    
    if (!facultyId) {
      return res.status(400).json({ message: 'Faculty ID is required' });
    }
    

    const currentDate = date ? new Date(date) : new Date();
    const currentTime = time || (new Date().getHours() < 14 ? 'FN' : 'AN');
    
    console.log('Searching for faculty allocation with:', {
      facultyId,
      date: currentDate.toISOString().split('T')[0],
      time: currentTime
    });
    

    const allFacultyAllocations = await FacultyAllocation.find({
      facultyId: facultyId
    })
    .populate('exam')
    .populate('room')
    .populate('previousRoom', 'room_no block floor_no');
    
    console.log('All faculty allocations found:', allFacultyAllocations.length);
    
   
    const matchingAllocations = allFacultyAllocations.filter(allocation => {
      if (!allocation.exam) return false;
      
      const examDate = new Date(allocation.exam.date);
      const searchDate = new Date(currentDate);
      

      const examDateStr = examDate.toISOString().split('T')[0];
      const searchDateStr = searchDate.toISOString().split('T')[0];
      
      console.log('Comparing dates:', {
        examDate: examDateStr,
        searchDate: searchDateStr,
        examTime: allocation.exam.time,
        searchTime: currentTime,
        match: examDateStr === searchDateStr && allocation.exam.time === currentTime
      });
      
      return examDateStr === searchDateStr && allocation.exam.time === currentTime;
    });
    
    console.log('Matching allocations found:', matchingAllocations.length);
    
    if (matchingAllocations.length === 0) {
    
      console.log('No matching allocations. All allocations for faculty:', 
        allFacultyAllocations.map(a => ({
          subject: a.exam?.subject,
          date: a.exam?.date,
          time: a.exam?.time,
          room: a.room?.room_no
        }))
      );
      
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
    
    console.log('Using faculty allocation:', facultyAllocation);
    
    
    // Every exam in the same date and session: with mixed seating a room holds
    // students of several papers, and the invigilator looks after all of them.
    const dutyDay = new Date(facultyAllocation.exam.date).toISOString().split('T')[0];
    const dayStart = new Date(`${dutyDay}T00:00:00.000Z`);
    const sessionExamIds = (await ExamSchedule.find({
      date: { $gte: dayStart, $lt: new Date(dayStart.getTime() + 86400000) },
      time: facultyAllocation.exam.time
    }, '_id').lean()).map(e => e._id);

    const seatAllocations = (await SeatAllocation.find({
      exam: { $in: sessionExamIds },
      room: facultyAllocation.room._id
    })
    .populate('student')
    .populate('exam')
    .populate('room'))
    // A1, A2, ... A10, B1 (natural order, not A1, A10, A2)
    .sort((a, b) => a.seatNumber.localeCompare(b.seatNumber, undefined, { numeric: true }));
    
    console.log(`Found ${seatAllocations.length} seat allocations`);
    
    
    const attendanceRecords = await Attendance.find({
      exam: { $in: sessionExamIds },
      room: facultyAllocation.room._id,
      'invigilator.facultyId': facultyId
    });
    
    console.log(`Found ${attendanceRecords.length} attendance records`);
    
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
        status: 'present',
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
        malpracticeCount: studentsWithAttendance.filter(s => s.attendance.malpractice?.reported).length
      },
      currentDate: currentDate.toDateString(),
      currentTime: currentTime
    };
    
    console.log('Sending response with summary:', responseData.summary);
    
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
    
    console.log('Marking attendance:', { studentId, examId, roomId, status, facultyId });
    
    if (!studentId || !examId || !roomId || !status || !facultyId || !facultyName) {
      return res.status(400).json({ message: 'All fields are required' });
    }
    
  
    const exam = await ExamSchedule.findById(examId);
    if (!exam) {
      return res.status(404).json({ message: 'Exam not found' });
    }
    
 
    const attendanceData = {
      student: studentId,
      exam: examId,
      room: roomId,
      invigilator: {
        facultyId: facultyId,
        facultyName: facultyName
      },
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
    
    console.log('Attendance marked:', attendance);
    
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
    
    console.log('Reporting malpractice:', { studentId, examId, description, facultyId });
    
    if (!studentId || !examId || !description || !facultyId || !facultyName) {
      return res.status(400).json({ message: 'All fields are required' });
    }
    
   
    const exam = await ExamSchedule.findById(examId);
    if (!exam) {
      return res.status(404).json({ message: 'Exam not found' });
    }
    
    
    let attendance = await Attendance.findOne({ student: studentId, exam: examId });
    
    if (!attendance) {

      attendance = new Attendance({
        student: studentId,
        exam: examId,
        room: req.body.roomId,
        invigilator: {
          facultyId: facultyId,
          facultyName: facultyName
        },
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
      attendance.invigilator = {
        facultyId: facultyId,
        facultyName: facultyName
      };
    }
    
    await attendance.save();
    
    console.log('Malpractice reported:', attendance);
    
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
      .populate('student')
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