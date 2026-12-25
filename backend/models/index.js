import mongoose from 'mongoose';
const userSchema = new mongoose.Schema({
  userId: { type: String, unique: true, required: true },
  name: { type: String, required: true },
  password: { type: String, required: true },
 
  role: { type: String, required: true, enum: ['student', 'invigilator', 'admin'] },
  // Invigilators only: which duties Smart Allocate gives them.
  designation: { type: String, enum: ['faculty', 'lab technician'] },
  // Public demo logins: the password can't be changed (the nightly refresh resets it).
  demo: { type: Boolean, default: false },
  // Read-only login (the demo admin): may view everything but change nothing.
  readOnly: { type: Boolean, default: false },
  // Set when an admin creates the login: the user must first choose their own password.
  mustChangePassword: { type: Boolean, default: false }
});

const Student = mongoose.model('Studentschema', userSchema);   // ✔ Variable name is Student
const Invigilator = mongoose.model('Invigilator', userSchema);
const Admin = mongoose.model('Admin', userSchema);

function getModelByRole(role) {
  if (role === 'student') return Student;      // ✔ Corrected
  if (role === 'invigilator') return Invigilator;
  if (role === 'admin') return Admin;
  return null;
}

export {
  Student,
  Invigilator,
  Admin,
  getModelByRole
};
