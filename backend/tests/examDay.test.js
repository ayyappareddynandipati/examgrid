// Exam-day features: live board, emergency room swap and invigilator help alerts.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';

const DATE = '2026-12-21';
const Q = `date=${DATE}&time=FN`;
let srv;
const s = {};
const call = (...a) => srv.call(...a);

before(async () => {
  srv = await startServer();
  s.admin = await srv.login('admin', 'admin', 'admin');
  const add = (body) => call('POST', '/api/auth/add', { token: s.admin, body });
  await add({ role: 'invigilator', userId: 'FAC001', name: 'Dr. One', password: 'p1' });
  await add({ role: 'invigilator', userId: 'FAC002', name: 'Dr. Two', password: 'p2' });
  await add({ role: 'student', userId: '22A91A0501', name: 'Aarav', password: 's1' });

  await call('POST', '/api/rooms/bulk', {
    token: s.admin,
    body: [
      { room_no: 'A101', floor_no: 1, block: 'BG', capacity: 30, room_type: 'classroom' },
      { room_no: 'A201', floor_no: 2, block: 'BG', capacity: 30, room_type: 'classroom' },
      { room_no: 'S1', floor_no: 1, block: 'BG', capacity: 2, room_type: 'lab' },
      { room_no: 'C301', floor_no: 3, block: 'CV', capacity: 40, room_type: 'lab' },
      { room_no: 'D101', floor_no: 1, block: 'BG', capacity: 30, room_type: 'lab' },
      { room_no: 'DH1', floor_no: 0, block: 'BG', capacity: 10, room_type: 'drawinghall' },
    ],
  });
  s.rooms = Object.fromEntries((await call('GET', '/api/rooms', { token: s.admin })).data.map((r) => [r.room_no, r._id]));

  const os = await call('POST', '/api/exam-schedules', {
    token: s.admin,
    body: { date: DATE, time: 'FN', subject: 'OS', subjectCode: 'CS301', department: 'CS', semester: '5', type: 'regular' },
  });
  const db = await call('POST', '/api/exam-schedules', {
    token: s.admin,
    body: { date: DATE, time: 'FN', subject: 'DB', subjectCode: 'CS302', department: 'CS', semester: '5', type: 'regular' },
  });
  s.examId = os.data?._id || os.data?.exam?._id;
  s.otherExamId = db.data?._id || db.data?.exam?._id;

  const student = (regNo, code, subject) =>
    ({ name: regNo, regNo, department: 'CS', semester: '5', examDate: DATE, subject, subjectCode: code });
  await call('POST', '/api/students/bulk', {
    token: s.admin,
    body: [
      student('22A91A0501', 'CS301', 'OS'), student('22A91A0502', 'CS301', 'OS'), student('22A91A0503', 'CS301', 'OS'),
      student('22A91A0510', 'CS302', 'DB'),
    ],
  });
  // OS → classrooms, DB → the drawing hall.
  const a1 = await call('POST', '/api/allocate-seats', { token: s.admin, body: { examId: s.examId, roomType: 'classroom' } });
  const a2 = await call('POST', '/api/allocate-seats', { token: s.admin, body: { examId: s.otherExamId, roomType: 'drawinghall' } });
  assert.ok(a1.status < 300 && a2.status < 300, JSON.stringify([a1.data, a2.data]).slice(0, 300));
  s.osRoom = a1.data.allocations[0].room?._id ?? a1.data.allocations[0].room;
  s.osRoomNo = Object.keys(s.rooms).find((k) => s.rooms[k] === String(s.osRoom));
  s.dbRoom = a2.data.allocations[0].room?._id ?? a2.data.allocations[0].room;

  const duty = await call('POST', '/api/faculty-allocations', {
    token: s.admin,
    body: { facultyName: 'Dr. One', facultyId: 'FAC001', role: 'invigilator', designation: 'faculty', email: 'one@example.com', exam: s.examId, room: s.osRoom },
  });
  assert.ok(duty.status < 300, JSON.stringify(duty.data));

  s.fac1 = await srv.login('invigilator', 'FAC001', 'p1');
  s.fac2 = await srv.login('invigilator', 'FAC002', 'p2');
  s.student = await srv.login('student', '22A91A0501', 's1');
});

after(async () => { await srv?.stop(); });

// ---------- access ----------

test('only the admin can see the board and swap rooms', async () => {
  for (const t of [s.fac1, s.student]) {
    assert.equal((await call('GET', `/api/exam-day/board?${Q}`, { token: t })).status, 403);
    assert.equal((await call('POST', '/api/exam-day/swap', { token: t, body: {} })).status, 403);
  }
  assert.equal((await call('GET', `/api/exam-day/board?${Q}`)).status, 401);
});

test('students cannot send help alerts', async () => {
  const r = await call('POST', '/api/exam-day/alerts', { token: s.student, body: { date: DATE, time: 'FN', type: 'unwell' } });
  assert.equal(r.status, 403);
});

// ---------- live board ----------

test('board needs a valid date and session', async () => {
  assert.equal((await call('GET', '/api/exam-day/board?date=nope&time=FN', { token: s.admin })).status, 400);
  assert.equal((await call('GET', `/api/exam-day/board?date=${DATE}&time=XX`, { token: s.admin })).status, 400);
});

test('board lists every room in use with its students and invigilators', async () => {
  const b = (await call('GET', `/api/exam-day/board?${Q}`, { token: s.admin })).data;
  assert.equal(b.summary.students, 4);
  assert.equal(b.summary.rooms, 2);
  assert.equal(b.summary.spareRooms, 4);
  const os = b.rooms.find((r) => String(r.room._id) === String(s.osRoom));
  assert.equal(os.students, 3);
  assert.deepEqual(os.invigilators.map((i) => i.facultyId), ['FAC001']);
  assert.deepEqual(os.exams.map((e) => e.subjectCode), ['CS301']);
});

// ---------- help alerts ----------

test('invigilator sends a help alert for their own room', async () => {
  const r = await call('POST', '/api/exam-day/alerts', {
    token: s.fac1, body: { date: DATE, time: 'FN', type: 'answer_sheets', note: 'Need 10 more' },
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(String(r.data.alert.room), String(s.osRoom));
  assert.equal(r.data.alert.facultyId, 'FAC001');
  s.alertId = r.data.alert._id;
});

test('a second tap within two minutes does not create a duplicate', async () => {
  const r = await call('POST', '/api/exam-day/alerts', { token: s.fac1, body: { date: DATE, time: 'FN', type: 'answer_sheets' } });
  assert.equal(r.status, 200);
  assert.equal(r.data.duplicate, true);
  assert.equal(r.data.alert._id, s.alertId);
});

test('an invigilator with no duty in the session cannot send alerts', async () => {
  const r = await call('POST', '/api/exam-day/alerts', { token: s.fac2, body: { date: DATE, time: 'FN', type: 'unwell' } });
  assert.equal(r.status, 404);
});

test('an invigilator cannot send an alert as someone else', async () => {
  // facultyId in the body is ignored for invigilators.
  const r = await call('POST', '/api/exam-day/alerts', { token: s.fac2, body: { date: DATE, time: 'FN', type: 'unwell', facultyId: 'FAC001' } });
  assert.equal(r.status, 404);
});

test('unknown alert types are rejected', async () => {
  const r = await call('POST', '/api/exam-day/alerts', { token: s.fac1, body: { date: DATE, time: 'FN', type: 'pizza' } });
  assert.equal(r.status, 400);
});

test('the alert shows on the board against the room', async () => {
  const b = (await call('GET', `/api/exam-day/board?${Q}`, { token: s.admin })).data;
  assert.equal(b.summary.openAlerts, 1);
  assert.equal(b.alerts[0].type, 'answer_sheets');
  assert.equal(b.alerts[0].note, 'Need 10 more');
  assert.equal(String(b.rooms[0].room._id), String(s.osRoom), 'room with an alert is listed first');
  assert.equal(b.rooms[0].openAlerts, 1);
});

test('admin acknowledges; the invigilator sees the new status', async () => {
  const r = await call('PATCH', `/api/exam-day/alerts/${s.alertId}`, { token: s.admin, body: { status: 'acknowledged' } });
  assert.equal(r.status, 200);
  const mine = (await call('GET', `/api/exam-day/alerts/mine?${Q}`, { token: s.fac1 })).data;
  assert.equal(mine.alerts[0].status, 'acknowledged');
  assert.equal(String(mine.room._id), String(s.osRoom));
});

test('invigilators cannot change alert status', async () => {
  const r = await call('PATCH', `/api/exam-day/alerts/${s.alertId}`, { token: s.fac1, body: { status: 'resolved' } });
  assert.equal(r.status, 403);
});

// ---------- room swap ----------

test('spare rooms are listed nearest first and exclude rooms in use or too small', async () => {
  const r = await call('GET', `/api/exam-day/swap-options?${Q}&roomId=${s.osRoom}`, { token: s.admin });
  assert.equal(r.status, 200);
  assert.equal(r.data.studentsToMove, 3);
  const names = r.data.options.map((o) => o.room_no);
  assert.ok(!names.includes(s.osRoomNo), 'not the room itself');
  assert.ok(!names.includes('S1'), 'S1 is too small');
  assert.ok(!names.some((n) => s.rooms[n] === String(s.dbRoom)), 'not a room used by the other exam');
  assert.equal(r.data.options.at(-1).room_no, 'C301', 'other block comes last');
});

test('swap is refused into a room that is too small or already in use', async () => {
  const small = await call('POST', '/api/exam-day/swap', {
    token: s.admin, body: { date: DATE, time: 'FN', fromRoomId: s.osRoom, toRoomId: s.rooms.S1 },
  });
  assert.equal(small.status, 400);
  const busy = await call('POST', '/api/exam-day/swap', {
    token: s.admin, body: { date: DATE, time: 'FN', fromRoomId: s.osRoom, toRoomId: s.dbRoom },
  });
  assert.equal(busy.status, 409);
});

test('marking attendance before the swap', async () => {
  const inv = (await call('GET', `/api/attendance/invigilator/FAC001?${Q}`, { token: s.fac1 })).data;
  const first = inv.students[0];
  const r = await call('POST', '/api/attendance/mark-attendance', {
    token: s.fac1,
    body: { studentId: first.student._id, examId: s.examId, roomId: s.osRoom, status: 'absent', facultyId: 'FAC001', facultyName: 'Dr. One' },
  });
  assert.ok(r.status < 300, JSON.stringify(r.data));
});

test('emergency swap moves students, invigilator, attendance and open alerts', async () => {
  s.newRoom = s.rooms.C301;
  const r = await call('POST', '/api/exam-day/swap', {
    token: s.admin, body: { date: DATE, time: 'FN', fromRoomId: s.osRoom, toRoomId: s.newRoom, reason: 'Fan not working' },
  });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.swap.studentsMoved, 3);
  assert.equal(r.data.swap.invigilatorsMoved, 1);

  const b = (await call('GET', `/api/exam-day/board?${Q}`, { token: s.admin })).data;
  assert.ok(!b.rooms.some((x) => String(x.room._id) === String(s.osRoom)), 'old room is empty');
  const moved = b.rooms.find((x) => String(x.room._id) === String(s.newRoom));
  assert.equal(moved.students, 3);
  assert.equal(moved.marked, 1, 'attendance moved with the students');
  assert.equal(moved.absent, 1);
  assert.equal(moved.openAlerts, 1, 'open alert moved with the room');
  assert.equal(b.swaps[0].reason, 'Fan not working');
});

test('the invigilator sees the new room, their students and the change notice', async () => {
  const inv = (await call('GET', `/api/attendance/invigilator/FAC001?${Q}`, { token: s.fac1 })).data;
  assert.equal(inv.roomInfo.room_no, 'C301');
  assert.equal(inv.students.length, 3);
  assert.equal(inv.summary.absentCount, 1);
  assert.equal(inv.roomChange.from.room_no, s.osRoomNo);
  assert.equal(inv.roomChange.reason, 'Fan not working');
  const mine = (await call('GET', `/api/exam-day/alerts/mine?${Q}`, { token: s.fac1 })).data;
  assert.equal(mine.room.room_no, 'C301', 'help panel sees the new room');
});

test('the student sees the new room and where they moved from; seat number is kept', async () => {
  const before = s.osRoomNo;
  const mine = (await call('GET', '/api/allocations', { token: s.student })).data;
  assert.equal(mine.length, 1);
  assert.equal(mine[0].room.room_no, 'C301');
  assert.equal(mine[0].previousRoom.room_no, before);
  assert.match(mine[0].seatNumber, /^[A-Z]\d+$/);
});

test('the old room is free again for this session', async () => {
  const r = await call('GET', `/api/exam-day/swap-options?${Q}&roomId=${s.newRoom}`, { token: s.admin });
  assert.ok(r.data.options.some((o) => String(o._id) === String(s.osRoom)));
});

test('swapping an empty room is refused', async () => {
  const r = await call('POST', '/api/exam-day/swap', {
    token: s.admin, body: { date: DATE, time: 'FN', fromRoomId: s.osRoom, toRoomId: s.rooms.D101 },
  });
  assert.equal(r.status, 400);
});
