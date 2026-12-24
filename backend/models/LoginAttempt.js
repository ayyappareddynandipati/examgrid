import mongoose from 'mongoose';

// Counts password checks per login and network (see middleware/loginLimit.js).
// Kept in the database because serverless instances don't share memory.
const loginAttemptSchema = new mongoose.Schema({
  _id: String,
  count: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
});

// MongoDB deletes each record by itself once expiresAt has passed.
loginAttemptSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('LoginAttempt', loginAttemptSchema);
