import mongoose from 'mongoose';

const facultyAllocationSchema = new mongoose.Schema({
  facultyName: {
    type: String,
    required: true,
    trim: true
  },
  facultyId: {
    type: String,
    required: true,
    trim: true
  },
  designation: {
    type: String,
    required: true,
    enum: ['faculty', 'lab technician', 'Faculty', 'Lab Technician'],
    default: 'faculty'
  },
  role: {
    type: String,
    required: true,
    enum: ['invigilator', 'chief_invigilator', 'supervisor'],
    default: 'invigilator'
  },
  // May be empty: invigilator logins have no email address.
  email: {
    type: String,
    default: '',
    trim: true,
  },
  exam: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ExamSchedule',
    required: true
  },
  room: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Room',
    required: true
  },
  // Set when the exam cell moves this exam out of a room on the day (room swap).
  previousRoom: { type: mongoose.Schema.Types.ObjectId, ref: 'Room' },
  roomChangedAt: { type: Date },
  roomChangeReason: { type: String, trim: true },
  allocationDate: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

facultyAllocationSchema.index({ facultyId: 1, exam: 1 }, { unique: true });
// The live board and the duty page look duties up by exam.
facultyAllocationSchema.index({ exam: 1 });

export default mongoose.model('FacultyAllocation', facultyAllocationSchema);
