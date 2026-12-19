import mongoose from 'mongoose';

// A request for help sent by an invigilator from the exam hall.
export const ALERT_TYPES = ['answer_sheets', 'unwell', 'malpractice', 'question_paper', 'relief', 'other'];

const examAlertSchema = new mongoose.Schema({
  facultyId: { type: String, required: true, trim: true },
  facultyName: { type: String, required: true, trim: true },
  exam: { type: mongoose.Schema.Types.ObjectId, ref: 'ExamSchedule', required: true },
  room: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
  examDate: { type: Date, required: true }, // 00:00 UTC of the exam day
  examTime: { type: String, enum: ['FN', 'AN'], required: true },
  type: { type: String, enum: ALERT_TYPES, required: true },
  note: { type: String, trim: true, maxlength: 300, default: '' },
  status: { type: String, enum: ['open', 'acknowledged', 'resolved'], default: 'open' },
  acknowledgedAt: { type: Date },
  resolvedAt: { type: Date },
  handledBy: { type: String },
}, { timestamps: true });

examAlertSchema.index({ examDate: 1, examTime: 1, status: 1 });

export default mongoose.model('ExamAlert', examAlertSchema);
