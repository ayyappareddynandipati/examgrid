// One-time move from the older format, where each student record held one exam,
// to the Registration collection. Run once after updating: npm run migrate-registrations
// It only adds registrations (nothing is deleted) and is safe to run again.
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import ExamSchedule from '../models/ExamSchedule.js';
import Registration from '../models/Registration.js';
import SeatAllocation from '../models/SeatAllocation.js';
import Student from '../models/Student.js';
import { matchExam } from '../utils/registrations.js';

dotenv.config({ quiet: true });

async function main() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set');
  await mongoose.connect(process.env.MONGODB_URI);
  await Registration.init();

  const exams = await ExamSchedule.find({ isActive: { $ne: false } }).lean();
  // Read directly: the exam fields are no longer part of the Student model.
  const students = await Student.collection.find().toArray();
  const pairs = new Map();
  const add = (student, exam) => pairs.set(`${student} ${exam}`, { student, exam });

  // Seats first: they also cover exams that a later upload replaced on the record.
  const studentIds = new Set(students.map((s) => String(s._id)));
  const examIds = new Set(exams.map((e) => String(e._id)));
  for (const seat of await SeatAllocation.find({}, 'student exam').lean()) {
    if (studentIds.has(String(seat.student)) && examIds.has(String(seat.exam))) add(seat.student, seat.exam);
  }

  const unmatched = [];
  for (const student of students) {
    if (!student.examDate) continue;
    const { exam, error } = matchExam(exams, student);
    if (exam) add(student._id, exam._id);
    else unmatched.push(`${student.regNo}: ${error}`);
  }

  const ops = [...pairs.values()].map((pair) => ({ updateOne: { filter: pair, update: { $setOnInsert: pair }, upsert: true } }));
  const added = ops.length ? (await Registration.bulkWrite(ops)).upsertedCount : 0;
  console.log(`${added} registrations added, ${ops.length - added} already there`);
  if (unmatched.length) console.log(`${unmatched.length} students not registered:\n${unmatched.join('\n')}`);
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
