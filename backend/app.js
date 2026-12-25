import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';

import roomRoutes from './routes/roomRoutes.js';
import examScheduleRoutes from './routes/examScheduleRoutes.js';
import studentRoutes from './routes/studentRoutes.js';
import seatAllocationRoutes from './routes/seatAllocationRoutes.js';
import facultyAllocationRoutes from './routes/facultyAllocationRoutes.js';
import authRoutes from './routes/authRoutes.js';
import attendanceRoutes from './routes/attendanceRoutes.js';
import sendMailsRoutes from './routes/Sendmailsroute.js';
import examDayRoutes from './routes/examDayRoutes.js';
import registrationRoutes from './routes/registrationRoutes.js';
import { getHallTicket } from './controllers/hallTicketController.js';
import { getMyExams } from './controllers/myExamsController.js';
import { getStats, warmUp } from './controllers/statsController.js';
import demoRoutes from './routes/demoRoutes.js';
import { authenticate, authorize, adminForWrites, studentListOnly } from './middleware/auth.js';

dotenv.config();

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is not set. Add it to backend/.env (any long random string).');
  process.exit(1);
}

let cachedConnection = null;

/** Connect to MongoDB once and reuse the connection across serverless invocations. */
export async function connectDb() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!cachedConnection) {
    cachedConnection = mongoose.connect(process.env.MONGODB_URI).catch((err) => {
      cachedConnection = null;
      throw err;
    });
  }
  await cachedConnection;
  return mongoose.connection;
}

const app = express();

// Vercel and Render put one proxy in front of the app. Trusting it makes req.ip the
// visitor's address, which the login limit uses.
app.set('trust proxy', 1);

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

app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    message: 'ExamGrid API is running',
    timestamp: new Date().toISOString(),
  });
});

// Ensure MongoDB is connected before any database-backed route runs on serverless.
app.use(async (req, res, next) => {
  try {
    await connectDb();
    next();
  } catch (err) {
    next(err);
  }
});

// Every route needs a login except /api/auth/login, /api/auth/change-password
// (checks the current password itself), /api/auth/logout, /api/health and /api/warm.
app.get('/api/warm', warmUp);
app.use('/api/auth', authRoutes);
app.get('/api/stats', authenticate, authorize('admin'), getStats);
app.use('/api/rooms', authenticate, adminForWrites, roomRoutes);
app.use('/api/exam-schedules', authenticate, adminForWrites, examScheduleRoutes);
app.use('/api/students', authenticate, authorize('admin', 'student'), studentListOnly, adminForWrites, studentRoutes);
app.use('/api/registrations', authenticate, authorize('admin', 'student'), adminForWrites, registrationRoutes);
app.get('/api/hall-ticket', authenticate, authorize('student'), getHallTicket);
app.get('/api/my-exams', authenticate, authorize('student'), getMyExams);
app.use('/api/faculty-allocations', authenticate, authorize('admin', 'invigilator'), adminForWrites, facultyAllocationRoutes);
app.use('/api/attendance', authenticate, authorize('invigilator', 'admin'), attendanceRoutes);
app.use('/api/send-mails', authenticate, authorize('admin'), sendMailsRoutes);
app.use('/api/exam-day', authenticate, examDayRoutes); // live board, room swap, help alerts
app.use('/api/demo', demoRoutes); // demo data refresh, protected by DEMO_REFRESH_KEY
app.use('/api', seatAllocationRoutes); // checks are set per route in the routes file

app.use((err, req, res, _next) => {
  console.error(err.stack);
  res.status(500).json({
    message: 'Something went wrong!',
    error: process.env.NODE_ENV === 'development' ? err.message : {},
  });
});

app.use('*', (req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

export default app;
