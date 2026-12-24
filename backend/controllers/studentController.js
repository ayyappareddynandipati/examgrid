import ExamSchedule from '../models/ExamSchedule.js';
import Registration from '../models/Registration.js';
import Student from '../models/Student.js';
import { matchExam, sessionKey } from '../utils/registrations.js';

export const getAllStudents = async (req, res) => {
  try {
    const query = { isActive: { $ne: false } };
    // A student only ever gets their own record (regNo is stored lowercase).
    if (req.user?.role === 'student') {
      query.regNo = String(req.user.userId || '').trim().toLowerCase();
    }

    const students = await Student.find(query)
      .sort({ department: 1, semester: 1, regNo: 1 });

    res.json(students);
  } catch (error) {
    console.error('Error fetching students:', error);
    res.status(500).json({ 
      message: 'Error fetching students',
      error: error.message 
    });
  }
};

export const getStudentById = async (req, res) => {
  try {
    const student = await Student.findById(req.params.id);
    if (!student) {
      return res.status(404).json({ message: 'Student not found' });
    }
    res.json(student);
  } catch (error) {
    console.error('Error fetching student:', error);
    res.status(500).json({ 
      message: 'Error fetching student',
      error: error.message 
    });
  }
};

export const createStudent = async (req, res) => {
  try {
    
    const student = new Student(req.body);
    const savedStudent = await student.save();
    
    res.status(201).json(savedStudent);
  } catch (error) {
    console.error('Error creating student:', error);
    
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern)[0];
      return res.status(400).json({ 
        message: `Student with this ${field} already exists`,
        field: field,
        value: error.keyValue[field]
      });
    }
    
    if (error.name === 'ValidationError') {
      const validationErrors = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({ 
        message: 'Validation failed',
        errors: validationErrors
      });
    }
    
    res.status(400).json({ 
      message: 'Error creating student',
      error: error.message 
    });
  }
};

export const updateStudent = async (req, res) => {
  try {
    
    const student = await Student.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );
    
    if (!student) {
      return res.status(404).json({ message: 'Student not found' });
    }
    
    res.json(student);
  } catch (error) {
    console.error('Error updating student:', error);
    
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern)[0];
      return res.status(400).json({ 
        message: `Student with this ${field} already exists`,
        field: field,
        value: error.keyValue[field]
      });
    }
    
    if (error.name === 'ValidationError') {
      const validationErrors = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({ 
        message: 'Validation failed',
        errors: validationErrors
      });
    }
    
    res.status(400).json({ 
      message: 'Error updating student',
      error: error.message 
    });
  }
};

export const deleteStudent = async (req, res) => {
  try {
    
    const student = await Student.findByIdAndDelete(req.params.id);
    if (!student) {
      return res.status(404).json({ message: 'Student not found' });
    }
    
    await Registration.deleteMany({ student: student._id });
    res.json({ message: 'Student deleted successfully' });
  } catch (error) {
    console.error('Error deleting student:', error);
    res.status(500).json({ 
      message: 'Error deleting student',
      error: error.message 
    });
  }
};

// Registers saved students for the exams named in their rows. A row is refused,
// with the reason, when its exam is not found or clashes with another exam of
// that student. Rows without any exam details only save the student.
async function registerRows(valid) {
  const errors = [];
  const rows = valid.filter(({ row }) => row.examDate || row.subjectCode || row.subject);
  const regNos = [...new Set(rows.map(({ row }) => row.regNo))];
  const [exams, students] = await Promise.all([
    ExamSchedule.find({ isActive: { $ne: false } }).lean(),
    Student.find({ regNo: { $in: regNos } }, 'regNo').lean(),
  ]);
  const studentIds = new Map(students.map((s) => [s.regNo, s._id]));
  const examById = new Map(exams.map((e) => [String(e._id), e]));

  // Exams already taken up, per student and session: "studentId 2026-12-21 FN" → exam.
  const taken = new Map();
  const slot = (studentId, exam) => `${studentId} ${sessionKey(exam)}`;
  for (const r of await Registration.find({ student: { $in: students.map((s) => s._id) } }).lean()) {
    const exam = examById.get(String(r.exam));
    if (exam) taken.set(slot(r.student, exam), exam);
  }

  const toAdd = [];
  let alreadyRegistered = 0;
  for (const { index, row } of rows) {
    const { exam, error } = matchExam(exams, row);
    if (error) {
      errors.push({ index, regNo: row.regNo, error });
      continue;
    }
    const student = studentIds.get(row.regNo);
    const other = taken.get(slot(student, exam));
    if (!other) {
      taken.set(slot(student, exam), exam);
      toAdd.push({ student, exam: exam._id });
    } else if (String(other._id) === String(exam._id)) {
      alreadyRegistered += 1;
    } else {
      errors.push({ index, regNo: row.regNo, error: `Already registered for ${other.subjectCode} in the same session as ${exam.subjectCode}` });
    }
  }

  if (toAdd.length) {
    await Registration.bulkWrite(toAdd.map((pair) => ({
      updateOne: { filter: pair, update: { $setOnInsert: pair }, upsert: true },
    })));
  }
  return { counts: { added: toAdd.length, alreadyRegistered, notRegistered: errors.length }, errors };
}

export const bulkCreateStudents = async (req, res) => {
  try {

    const studentsData = req.body;

    if (!Array.isArray(studentsData) || studentsData.length === 0) {
      return res.status(400).json({ message: 'Input must be a non-empty array' });
    }

    const errors = [];
    const valid = []; // { index, row } for every usable row
    studentsData.forEach((raw, index) => {
      const text = (value) => (value ?? '').toString().trim();
      const row = {
        name: text(raw?.name),
        regNo: text(raw?.regNo).toLowerCase(),
        department: text(raw?.department).toUpperCase(),
        semester: text(raw?.semester),
        email: text(raw?.email).toLowerCase(),
        type: text(raw?.type).toLowerCase() || 'regular',
        examDate: raw?.examDate,
        time: text(raw?.time),
        subject: text(raw?.subject),
        subjectCode: text(raw?.subjectCode),
      };
      if (!row.name || !row.regNo || !row.department || !row.semester) {
        errors.push({ index, error: 'Missing required fields', data: raw });
      } else if (row.email && !row.email.includes('@')) {
        errors.push({ index, error: 'Invalid email format', data: raw });
      } else {
        valid.push({ index, row });
      }
    });

    // 1. Save each student once, however many exam rows they have.
    const rowsByRegNo = new Map();
    for (const { row } of valid) rowsByRegNo.set(row.regNo, [...(rowsByRegNo.get(row.regNo) ?? []), row]);
    const studentOps = [...rowsByRegNo].map(([regNo, rows]) => {
      // A supply paper can belong to an earlier semester, so it never changes
      // the semester of a student who is already stored.
      const regular = rows.find((row) => row.type === 'regular');
      const { name, department, semester } = regular ?? rows[0];
      const email = rows.find((row) => row.email)?.email;
      const placement = { department, semester };
      return {
        updateOne: {
          filter: { regNo },
          update: {
            $set: { name, isActive: true, ...(email && { email }), ...(regular && placement) },
            ...(!regular && { $setOnInsert: placement }),
          },
          upsert: true,
        },
      };
    });
    const result = studentOps.length ? await Student.bulkWrite(studentOps, { ordered: false }) : {};
    const totalInserted = result.upsertedCount || 0;
    const totalUpdated = result.modifiedCount || 0;

    // 2. Register them for their exams.
    const registration = await registerRows(valid);

    // Fetch latest students and stats
    const finalStudents = await Student.find({ isActive: { $ne: false } });
    const deptDistribution = finalStudents.reduce((acc, s) => {
      const dept = s.department || 'Unknown';
      acc[dept] = (acc[dept] || 0) + 1;
      return acc;
    }, {});


    res.status(201).json({
      message: 'Bulk upload completed',
      summary: {
        totalReceived: studentsData.length,
        validRecords: valid.length,
        uniqueRecords: rowsByRegNo.size,
        inserted: totalInserted,
        updated: totalUpdated,
        processingErrors: errors.length,
        finalTotalStudents: finalStudents.length,
        departmentDistribution: deptDistribution
      },
      registrations: registration.counts,
      errors: {
        processing: errors,
        registration: registration.errors
      }
    });
  } catch (error) {
    console.error('=== BULK CREATE STUDENTS ERROR ===', error);
    res.status(500).json({
      message: 'Error during bulk student upload',
      error: error.message
    });
  }
};


// Get students by department and semester
export const getStudentsByDeptAndSem = async (req, res) => {
  try {
    const { department, semester } = req.query;
    
    
    let query = { isActive: { $ne: false } };
    
    if (department) {
      query.department = department.toUpperCase();
    }
    
    if (semester) {
      query.semester = semester.toString();
    }
    
    const students = await Student.find(query)
      .sort({ regNo: 1 });
    
    
    res.json(students);
  } catch (error) {
    console.error('Error fetching students by dept/sem:', error);
    res.status(500).json({ 
      message: 'Error fetching students',
      error: error.message 
    });
  }
};

// Get department statistics
export const getDepartmentStats = async (req, res) => {
  try {
    const students = await Student.find({ isActive: { $ne: false } });
    
    const stats = students.reduce((acc, student) => {
      const dept = student.department || 'Unknown';
      const sem = student.semester || 'Unknown';
      
      if (!acc[dept]) {
        acc[dept] = { total: 0, semesters: {} };
      }
      
      acc[dept].total++;
      
      if (!acc[dept].semesters[sem]) {
        acc[dept].semesters[sem] = 0;
      }
      
      acc[dept].semesters[sem]++;
      
      return acc;
    }, {});
    
    res.json(stats);
  } catch (error) {
    console.error('Error fetching department stats:', error);
    res.status(500).json({ 
      message: 'Error fetching department statistics',
      error: error.message 
    });
  }
};