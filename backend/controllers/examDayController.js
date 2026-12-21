// Exam-day control: live board for the exam cell, emergency room swaps,
// and help alerts from invigilators.
import mongoose from 'mongoose';
import ExamSchedule from '../models/ExamSchedule.js';
import SeatAllocation from '../models/SeatAllocation.js';
import FacultyAllocation from '../models/FacultyAllocation.js';
import Attendance from '../models/Attendance.js';
import Room from '../models/Room.js';
import ExamAlert, { ALERT_TYPES } from '../models/ExamAlert.js';
import RoomSwap from '../models/RoomSwap.js';
import { toUtcDay } from '../utils/dates.js';

const DAY_MS = 86400000;
const DUPLICATE_WINDOW_MS = 2 * 60 * 1000;

// Reads ?date=yyyy-mm-dd&time=FN|AN (or the same fields in the body).
// Returns { day, time } or sends a 400 and returns null.
function readSession(source, res) {
  const day = toUtcDay(source.date);
  const time = source.time;
  if (!day || !['FN', 'AN'].includes(time)) {
    res.status(400).json({ message: 'A valid date and session (FN or AN) are required' });
    return null;
  }
  return { day, time };
}

const sessionExams = ({ day, time }) =>
  ExamSchedule.find({
    date: { $gte: day, $lt: new Date(day.getTime() + DAY_MS) },
    time,
    isActive: { $ne: false },
  }).lean();

const idOf = (v) => String(v?._id ?? v);

// ---------- live board ----------

export const getLiveBoard = async (req, res) => {
  try {
    const session = readSession(req.query, res);
    if (!session) return;

    const exams = await sessionExams(session);
    const examIds = exams.map((e) => e._id);
    const examById = new Map(exams.map((e) => [idOf(e), e]));

    const [seats, duties, attendance, alerts, swaps, allRooms] = await Promise.all([
      SeatAllocation.find({ exam: { $in: examIds } }, 'exam room').lean(),
      FacultyAllocation.find({ exam: { $in: examIds } }, 'facultyId facultyName designation exam room').lean(),
      Attendance.find({ exam: { $in: examIds } }, 'room status malpractice').lean(),
      ExamAlert.find({ examDate: session.day, examTime: session.time })
        .sort({ createdAt: -1 })
        .populate('room', 'room_no block floor_no')
        .populate('exam', 'subject subjectCode')
        .lean(),
      RoomSwap.find({ examDate: session.day, examTime: session.time })
        .sort({ createdAt: -1 })
        .populate('fromRoom', 'room_no block')
        .populate('toRoom', 'room_no block')
        .lean(),
      Room.find({}, 'room_no block floor_no capacity room_type isActive').lean(),
    ]);

    const roomById = new Map(allRooms.map((r) => [idOf(r), r]));
    const rooms = new Map();
    const entry = (roomId) => {
      const key = idOf(roomId);
      if (!rooms.has(key)) {
        rooms.set(key, {
          room: roomById.get(key) ?? { _id: key, room_no: '?' },
          exams: new Map(),
          invigilators: [],
          students: 0,
          marked: 0,
          absent: 0,
          malpractice: 0,
          openAlerts: 0,
        });
      }
      return rooms.get(key);
    };

    for (const s of seats) {
      const r = entry(s.room);
      r.students += 1;
      const exam = examById.get(idOf(s.exam));
      if (exam) r.exams.set(idOf(exam), { subject: exam.subject, subjectCode: exam.subjectCode });
    }
    for (const d of duties) {
      entry(d.room).invigilators.push({ facultyId: d.facultyId, facultyName: d.facultyName, designation: d.designation });
    }
    for (const a of attendance) {
      const r = entry(a.room);
      r.marked += 1;
      if (a.status === 'absent') r.absent += 1;
      if (a.malpractice?.reported) r.malpractice += 1;
    }
    for (const a of alerts) {
      if (a.status !== 'resolved' && a.room) entry(a.room._id).openAlerts += 1;
    }

    const roomList = [...rooms.values()]
      .map((r) => ({ ...r, exams: [...r.exams.values()] }))
      .sort((a, b) => b.openAlerts - a.openAlerts || String(a.room.room_no).localeCompare(String(b.room.room_no), undefined, { numeric: true }));

    const usedRoomIds = new Set(seats.map((s) => idOf(s.room)));
    const spareRooms = allRooms.filter((r) => r.isActive !== false && !usedRoomIds.has(idOf(r))).length;

    res.json({
      date: session.day.toISOString().split('T')[0],
      time: session.time,
      exams: exams.map((e) => ({ _id: e._id, subject: e.subject, subjectCode: e.subjectCode, department: e.department, semester: e.semester })),
      summary: {
        rooms: roomList.length,
        students: seats.length,
        marked: attendance.length,
        absent: roomList.reduce((n, r) => n + r.absent, 0),
        malpractice: roomList.reduce((n, r) => n + r.malpractice, 0),
        openAlerts: alerts.filter((a) => a.status !== 'resolved').length,
        spareRooms,
      },
      rooms: roomList,
      alerts,
      swaps,
    });
  } catch (error) {
    console.error('Live board error:', error);
    res.status(500).json({ message: 'Could not load the live board' });
  }
};

// ---------- room swap ----------

// Students (by exam) sitting in a room during the session, and the rooms in use.
async function roomUsage(session, roomId) {
  const exams = await sessionExams(session);
  const examIds = exams.map((e) => e._id);
  const seats = await SeatAllocation.find({ exam: { $in: examIds } }, 'room').lean();
  const usedRoomIds = new Set(seats.map((s) => idOf(s.room)));
  const studentsInRoom = seats.filter((s) => idOf(s.room) === String(roomId)).length;
  return { examIds, usedRoomIds, studentsInRoom };
}

export const getSwapOptions = async (req, res) => {
  try {
    const session = readSession(req.query, res);
    if (!session) return;
    const { roomId } = req.query;
    if (!mongoose.isValidObjectId(roomId)) return res.status(400).json({ message: 'Choose a room to move out of' });

    const fromRoom = await Room.findById(roomId).lean();
    if (!fromRoom) return res.status(404).json({ message: 'Room not found' });

    const { usedRoomIds, studentsInRoom } = await roomUsage(session, roomId);
    const candidates = await Room.find({ isActive: { $ne: false } }).lean();

    const options = candidates
      .filter((r) => !usedRoomIds.has(idOf(r)) && idOf(r) !== String(roomId) && r.capacity >= studentsInRoom)
      .map((r) => ({
        _id: r._id,
        room_no: r.room_no,
        block: r.block,
        floor_no: r.floor_no,
        capacity: r.capacity,
        room_type: r.room_type,
        sameBlock: r.block === fromRoom.block,
      }))
      // Nearest first: same block, then closest floor, then the smallest room that fits.
      .sort((a, b) =>
        Number(b.sameBlock) - Number(a.sameBlock) ||
        Math.abs(a.floor_no - fromRoom.floor_no) - Math.abs(b.floor_no - fromRoom.floor_no) ||
        a.capacity - b.capacity);

    res.json({ fromRoom, studentsToMove: studentsInRoom, options });
  } catch (error) {
    console.error('Swap options error:', error);
    res.status(500).json({ message: 'Could not find spare rooms' });
  }
};

export const swapRoom = async (req, res) => {
  try {
    const session = readSession(req.body, res);
    if (!session) return;
    const { fromRoomId, toRoomId } = req.body;
    const reason = String(req.body.reason ?? '').trim().slice(0, 200);

    if (!mongoose.isValidObjectId(fromRoomId) || !mongoose.isValidObjectId(toRoomId)) {
      return res.status(400).json({ message: 'Choose both rooms' });
    }
    if (String(fromRoomId) === String(toRoomId)) {
      return res.status(400).json({ message: 'Choose a different room to move to' });
    }

    const [fromRoom, toRoom] = await Promise.all([Room.findById(fromRoomId), Room.findById(toRoomId)]);
    if (!fromRoom || !toRoom) return res.status(404).json({ message: 'Room not found' });
    if (toRoom.isActive === false) return res.status(400).json({ message: `Room ${toRoom.room_no} is not in use` });

    const { examIds, usedRoomIds, studentsInRoom } = await roomUsage(session, fromRoomId);
    if (studentsInRoom === 0) {
      return res.status(400).json({ message: `No students are seated in ${fromRoom.room_no} in this session` });
    }
    if (usedRoomIds.has(String(toRoomId))) {
      return res.status(409).json({ message: `Room ${toRoom.room_no} is already in use in this session` });
    }
    if (toRoom.capacity < studentsInRoom) {
      return res.status(400).json({ message: `Room ${toRoom.room_no} seats ${toRoom.capacity}, but ${studentsInRoom} students need to move` });
    }

    const filter = { exam: { $in: examIds }, room: fromRoom._id };
    const changeFields = { room: toRoom._id, previousRoom: fromRoom._id, roomChangedAt: new Date(), roomChangeReason: reason };

    // Perform all room-swap writes atomically inside a Mongoose transaction when supported.
    const executeSwapWrites = async (dbSession) => {
      const opts = dbSession ? { session: dbSession } : {};
      const seatResult = await SeatAllocation.updateMany(filter, { $set: changeFields }, opts);
      const dutyResult = await FacultyAllocation.updateMany(filter, { $set: changeFields }, opts);
      await Attendance.updateMany(filter, { $set: { room: toRoom._id } }, opts);
      await ExamAlert.updateMany(
        { examDate: session.day, examTime: session.time, room: fromRoom._id, status: { $ne: 'resolved' } },
        { $set: { room: toRoom._id } },
        opts,
      );

      const [swap] = await RoomSwap.create(
        [
          {
            fromRoom: fromRoom._id,
            toRoom: toRoom._id,
            examDate: session.day,
            examTime: session.time,
            reason,
            studentsMoved: seatResult.modifiedCount,
            invigilatorsMoved: dutyResult.modifiedCount,
            swappedBy: req.user?.userId,
          },
        ],
        opts,
      );

      return { seatResult, dutyResult, swap };
    };

    let swapOutcome;
    const dbSession = await mongoose.startSession();
    try {
      await dbSession.withTransaction(async () => {
        swapOutcome = await executeSwapWrites(dbSession);
      });
    } catch (txError) {
      // Standalone MongoDB instances (e.g., local test runners without a replica set) do not support transactions.
      const msg = txError?.message || '';
      if (txError?.code === 20 || /transaction|replica set|sessions?.*not supported|retryable writes/i.test(msg)) {
        swapOutcome = await executeSwapWrites(null);
      } else {
        throw txError;
      }
    } finally {
      await dbSession.endSession();
    }

    const { seatResult, dutyResult, swap } = swapOutcome;

    res.json({
      message: `Moved ${seatResult.modifiedCount} students and ${dutyResult.modifiedCount} invigilator(s) from ${fromRoom.room_no} to ${toRoom.room_no}`,
      swap,
    });
  } catch (error) {
    console.error('Room swap error:', error);
    res.status(500).json({ message: 'Room swap failed' });
  }
};

// ---------- help alerts ----------

// The invigilator's duty in this session (their room and exam), or null.
async function findDuty(facultyId, session) {
  const exams = await sessionExams(session);
  return FacultyAllocation.findOne({ facultyId, exam: { $in: exams.map((e) => e._id) } }).lean();
}

export const createAlert = async (req, res) => {
  try {
    const session = readSession(req.body, res);
    if (!session) return;
    const { type } = req.body;
    if (!ALERT_TYPES.includes(type)) return res.status(400).json({ message: 'Unknown alert type' });

    // Invigilators always send as themselves; an admin may send for a faculty member.
    const facultyId = req.user.role === 'admin' ? (req.body.facultyId || req.user.userId) : req.user.userId;
    const duty = await findDuty(facultyId, session);
    if (!duty) return res.status(404).json({ message: 'You have no exam duty in this session' });

    // A second tap on the same button within two minutes isn't a new alert.
    const recent = await ExamAlert.findOne({
      facultyId,
      type,
      examDate: session.day,
      examTime: session.time,
      status: { $ne: 'resolved' },
      createdAt: { $gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
    });
    if (recent) return res.json({ alert: recent, duplicate: true });

    const alert = await ExamAlert.create({
      facultyId,
      facultyName: duty.facultyName,
      exam: duty.exam,
      room: duty.room,
      examDate: session.day,
      examTime: session.time,
      type,
      note: String(req.body.note ?? '').trim().slice(0, 300),
    });
    res.status(201).json({ alert });
  } catch (error) {
    console.error('Create alert error:', error);
    res.status(500).json({ message: 'Could not send the alert' });
  }
};

export const getMyAlerts = async (req, res) => {
  try {
    const session = readSession(req.query, res);
    if (!session) return;
    const facultyId = req.user.role === 'admin' ? (req.query.facultyId || req.user.userId) : req.user.userId;
    const [alerts, duty] = await Promise.all([
      ExamAlert.find({ facultyId, examDate: session.day, examTime: session.time }).sort({ createdAt: -1 }).lean(),
      findDuty(facultyId, session),
    ]);
    // The current room lets the invigilator's page notice a room swap without a reload.
    const room = duty ? await Room.findById(duty.room, 'room_no block floor_no').lean() : null;
    res.json({ alerts, room });
  } catch (error) {
    console.error('My alerts error:', error);
    res.status(500).json({ message: 'Could not load alerts' });
  }
};

export const updateAlert = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid alert' });
    if (!['acknowledged', 'resolved'].includes(status)) {
      return res.status(400).json({ message: 'Status must be acknowledged or resolved' });
    }
    const update = { status, handledBy: req.user?.userId };
    if (status === 'acknowledged') update.acknowledgedAt = new Date();
    if (status === 'resolved') update.resolvedAt = new Date();

    const alert = await ExamAlert.findByIdAndUpdate(id, { $set: update }, { new: true });
    if (!alert) return res.status(404).json({ message: 'Alert not found' });
    res.json({ alert });
  } catch (error) {
    console.error('Update alert error:', error);
    res.status(500).json({ message: 'Could not update the alert' });
  }
};
