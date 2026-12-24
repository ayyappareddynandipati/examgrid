import mongoose from 'mongoose';

// One row per student per exam they are due to write (a many-to-many link).
const registrationSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  exam: { type: mongoose.Schema.Types.ObjectId, ref: 'ExamSchedule', required: true },
}, { timestamps: true });

registrationSchema.index({ student: 1, exam: 1 }, { unique: true });
registrationSchema.index({ exam: 1 });

export default mongoose.model('Registration', registrationSchema);
