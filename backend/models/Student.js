import mongoose from 'mongoose';

// Who the student is. The exams they write are in the Registration collection.
const studentSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Student name is required'],
    trim: true
  },
  regNo: {
    type: String,
    required: [true, 'Registration number is required'],
    unique: true,
    trim: true,
    lowercase: true
  },
  department: {
    type: String,
    required: [true, 'Department is required'],
    trim: true,
    uppercase: true
  },
  semester: {
    type: String,
    required: [true, 'Semester is required'],
    trim: true
  },
  email: {
    type: String,
    trim: true,
    lowercase: true,
    validate: {
      validator: function(v) {
        return !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
      },
      message: 'Please enter a valid email address'
    }
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Indexes for better query performance
studentSchema.index({ department: 1, semester: 1 });
// studentSchema.index({ regNo: 1 });
studentSchema.index({ isActive: 1 });

// Pre-save middleware to ensure data consistency
studentSchema.pre('save', function() {
  // Ensure department is uppercase
  if (this.department) {
    this.department = this.department.toString().trim().toUpperCase();
  }
  
  // Ensure regNo is lowercase
  if (this.regNo) {
    this.regNo = this.regNo.toString().trim().toLowerCase();
  }
  
  // Ensure semester is string
  if (this.semester) {
    this.semester = this.semester.toString().trim();
  }
  
});

export default mongoose.model('Student', studentSchema);