import mongoose from 'mongoose';

// Log of rooms swapped on exam day: who moved, from where to where, and why.
const roomSwapSchema = new mongoose.Schema({
  fromRoom: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
  toRoom: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
  examDate: { type: Date, required: true }, // 00:00 UTC of the exam day
  examTime: { type: String, enum: ['FN', 'AN'], required: true },
  reason: { type: String, trim: true, maxlength: 200, default: '' },
  studentsMoved: { type: Number, default: 0 },
  invigilatorsMoved: { type: Number, default: 0 },
  swappedBy: { type: String },
}, { timestamps: true });

export default mongoose.model('RoomSwap', roomSwapSchema);
