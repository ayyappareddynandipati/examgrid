import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';

import roomRoutes from './routes/roomRoutes.js';
import examScheduleRoutes from './routes/examScheduleRoutes.js';
import studentRoutes from './routes/studentRoutes.js';
import seatAllocationRoutes from './routes/seatAllocationRoutes.js';
import facultyAllocationRoutes from './routes/facultyAllocationRoutes.js';
import authRoutes from './routes/authRoutes.js'
import attendanceRoutes from './routes/attendanceRoutes.js';
import sendMailsRoutes from './routes/Sendmailsroute.js';
import examDayRoutes from './routes/examDayRoutes.js';
import demoRoutes from './routes/demoRoutes.js';
import { authenticate, authorize, adminForWrites, studentListOnly } from './middleware/auth.js';
dotenv.config();

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is not set. Add it to backend/.env (any long random string).');
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 5000;

// Extra allowed frontend URLs come from CORS_ORIGINS (comma-separated),
// e.g. CORS_ORIGINS=https://your-app.vercel.app
const allowedOrigins = [
  'http://localhost:5173',
  ...(process.env.CORS_ORIGINS || '')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean),
];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Every route needs a login except /api/auth/login, /api/auth/change-password
// (checks the current password itself), /api/auth/init-admin and /api/health.
app.use('/api/auth', authRoutes);
app.use('/api/rooms', authenticate, adminForWrites, roomRoutes);
app.use('/api/exam-schedules', authenticate, adminForWrites, examScheduleRoutes);
app.use('/api/students', authenticate, studentListOnly, adminForWrites, studentRoutes);
app.use('/api/faculty-allocations', authenticate, adminForWrites, facultyAllocationRoutes);
app.use('/api/attendance', authenticate, authorize('invigilator', 'admin'), attendanceRoutes);
app.use('/api/send-mails', authenticate, authorize('admin'), sendMailsRoutes);
app.use('/api/exam-day', authenticate, examDayRoutes); // live board, room swap, help alerts
app.use('/api/demo', demoRoutes); // demo data refresh, protected by DEMO_REFRESH_KEY
app.use('/api', seatAllocationRoutes); // checks are set per route in the routes file

app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    message: 'ExamGrid API is running',
    timestamp: new Date().toISOString()
  });
});

mongoose.connect(process.env.MONGODB_URI)
  .then(() => {
    console.log('Connected to MongoDB');

    app.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
      console.log(`Health check: http://localhost:${PORT}/api/health`);
    });
  })
  .catch((error) => {
    console.error('MongoDB connection error:', error);
    process.exit(1);
  });

app.use((err, req, res, _next) => {
  console.error(err.stack);
  res.status(500).json({ 
    message: 'Something went wrong!', 
    error: process.env.NODE_ENV === 'development' ? err.message : {}
  });
});

app.use('*', (req, res) => {
  res.status(404).json({ message: 'Route not found' });
});