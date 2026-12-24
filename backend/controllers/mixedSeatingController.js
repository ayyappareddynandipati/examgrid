// POST /api/allocate-session: seat several exams of one session together in
// shared rooms, so that students writing the same paper don't sit side by side.
import mongoose from 'mongoose';
import SeatAllocation from '../models/SeatAllocation.js';
import Room from '../models/Room.js';
import ExamSchedule from '../models/ExamSchedule.js';
import { toUtcDay } from '../utils/dates.js';
import { describeClashes, studentsFor } from '../utils/registrations.js';
import { runInTransaction } from '../utils/transaction.js';
import { planMixedSeating } from '../utils/mixedSeating.js';

const DAY_MS = 86400000;
const dayKey = (value) => toUtcDay(value)?.toISOString().split('T')[0] ?? null;

export const allocateSession = async (req, res) => {
  try {
    const { examIds, roomType } = req.body;
    if (!Array.isArray(examIds) || examIds.length < 2 || !roomType) {
      return res.status(400).json({ message: 'Choose at least two exams and a room type' });
    }
    if (!examIds.every((id) => mongoose.isValidObjectId(id)) || new Set(examIds.map(String)).size !== examIds.length) {
      return res.status(400).json({ message: 'Invalid exam list' });
    }

    const exams = await ExamSchedule.find({ _id: { $in: examIds } }).lean();
    if (exams.length !== examIds.length) return res.status(404).json({ message: 'One or more exams were not found' });

    const day = dayKey(exams[0].date);
    const time = exams[0].time;
    if (!exams.every((e) => dayKey(e.date) === day && e.time === time)) {
      return res.status(400).json({ message: 'Mixed seating needs exams on the same date and session' });
    }

    // Students per exam, largest first.
    const groups = [];
    const empty = [];
    for (const exam of exams) {
      const students = await studentsFor(exam._id);
      if (students.length === 0) empty.push(`${exam.subject} (${exam.subjectCode})`);
      else groups.push({ key: String(exam._id), exam, students });
    }
    if (empty.length) {
      return res.status(400).json({ message: `No students are registered for: ${empty.join(', ')}` });
    }

    // Nobody can sit two papers at once.
    const clashes = await describeClashes(exams);
    if (clashes) return res.status(400).json({ message: clashes });

    // Rooms of the chosen type not already used by other exams in this session.
    const dayStart = new Date(`${day}T00:00:00.000Z`);
    const others = await ExamSchedule.find({
      date: { $gte: dayStart, $lt: new Date(dayStart.getTime() + DAY_MS) },
      time,
      _id: { $nin: examIds },
      isActive: { $ne: false },
    }, '_id').lean();
    const busy = new Set(
      (await SeatAllocation.find({ exam: { $in: others.map((e) => e._id) } }, 'room').lean()).map((a) => String(a.room)),
    );
    const rooms = (await Room.find({ isActive: { $ne: false }, room_type: roomType }).sort({ capacity: 1, room_no: 1 }).lean())
      .filter((r) => !busy.has(String(r._id)));

    const totalStudents = groups.reduce((n, g) => n + g.students.length, 0);
    const totalSeats = rooms.reduce((n, r) => n + r.capacity, 0);
    if (totalStudents > totalSeats) {
      return res.status(400).json({
        message: `Not enough ${roomType} seats: ${totalStudents} students, ${totalSeats} free seats in this session`,
      });
    }

    const plan = planMixedSeating(
      groups.map((g) => ({ key: g.key, students: g.students.map((s) => s._id) })),
      rooms,
    );

    const newSeats = plan.seats.map((s) => ({
      student: s.student,
      exam: s.group,
      room: s.room,
      seatNumber: s.seatNumber,
    }));
    await runInTransaction(async (opts) => {
      await SeatAllocation.deleteMany({ exam: { $in: examIds } }, opts);
      await SeatAllocation.insertMany(newSeats, opts);
    });

    const roomById = new Map(rooms.map((r) => [String(r._id), r]));
    const usedRooms = plan.roomsUsed.map((id) => roomById.get(String(id)));
    const perRoom = usedRooms.map((r) => {
      const inRoom = plan.seats.filter((s) => String(s.room) === String(r._id));
      const papers = groups
        .map((g) => ({ subjectCode: g.exam.subjectCode, count: inRoom.filter((s) => s.group === g.key).length }))
        .filter((p) => p.count > 0);
      return { room_no: r.room_no, block: r.block, capacity: r.capacity, students: inRoom.length, papers };
    });

    res.status(201).json({
      message: plan.sameNeighbours === 0
        ? `Seated ${totalStudents} students from ${groups.length} exams in ${usedRooms.length} room(s). No two students of the same paper sit next to each other.`
        : `Seated ${totalStudents} students from ${groups.length} exams in ${usedRooms.length} room(s). ${plan.sameNeighbours} pair(s) of same-paper students had to sit next to each other; add rooms to avoid this.`,
      stats: {
        students: totalStudents,
        exams: groups.length,
        rooms: usedRooms.length,
        sameNeighbours: plan.sameNeighbours,
        emptySeats: plan.emptySeats,
      },
      rooms: perRoom,
    });
  } catch (error) {
    console.error('Mixed seating error:', error);
    res.status(500).json({ message: 'Mixed seating failed' });
  }
};
