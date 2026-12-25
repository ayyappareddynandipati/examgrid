// Mixed seating through the API: several exams of one session share rooms.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';
import { todayIn } from '../utils/dates.js';

const DATE = todayIn(); // invigilators can mark attendance only during the session
let srv;
const s = {};
const call = (...a) => srv.call(...a);

const student = (regNo, code, subject) =>
  ({ name: regNo, regNo, department: 'CSE', semester: '5', examDate: DATE, subject, subjectCode: code });

before(async () => {
  srv = await startServer({}, { clock: '10:00' });
  s.admin = await srv.login('admin', 'admin', 'admin');
  await srv.addUser('invigilator', 'FAC001', 'Dr. One', 'p1');
  await call('POST', '/api/rooms/bulk', {
    token: s.admin,
    body: [
      { room_no: 'R1', floor_no: 1, block: 'BG', capacity: 20, room_type: 'classroom' },
      { room_no: 'R2', floor_no: 1, block: 'BG', capacity: 20, room_type: 'classroom' },
    ],
  });
  const exam = async (subject, subjectCode, time = 'FN') => {
    const r = await call('POST', '/api/exam-schedules', {
      token: s.admin, body: { date: DATE, time, subject, subjectCode, department: 'CSE', semester: '5', type: 'regular' },
    });
    return r.data?._id || r.data?.exam?._id;
  };
  s.os = await exam('OS', 'CS301');
  s.db = await exam('DB', 'CS302');
  s.cn = await exam('CN', 'CS303', 'AN');

  const list = [];
  for (let i = 1; i <= 10; i++) list.push(student(`CS241${String(i).padStart(2, '0')}`, 'CS301', 'OS'));
  for (let i = 1; i <= 10; i++) list.push(student(`CS242${String(i).padStart(2, '0')}`, 'CS302', 'DB'));
  list.push(student('CS24301', 'CS303', 'CN'));
  await call('POST', '/api/students/bulk', { token: s.admin, body: list });
});

after(async () => { await srv?.stop(); });

const allocationsFor = async (examId) => (await call('GET', `/api/allocations?examId=${examId}`, { token: s.admin })).data;

test('only the admin can run mixed seating', async () => {
  const fac = await srv.login('invigilator', 'FAC001', 'p1');
  assert.equal((await call('POST', '/api/allocate-session', { token: fac, body: {} })).status, 403);
});

test('needs at least two exams', async () => {
  const r = await call('POST', '/api/allocate-session', { token: s.admin, body: { examIds: [s.os], roomType: 'classroom' } });
  assert.equal(r.status, 400);
});

test('refuses exams from different sessions', async () => {
  const r = await call('POST', '/api/allocate-session', { token: s.admin, body: { examIds: [s.os, s.cn], roomType: 'classroom' } });
  assert.equal(r.status, 400);
  assert.match(r.data.message, /same date and session/);
});

test('two papers share one room with no same-paper neighbours', async () => {
  const r = await call('POST', '/api/allocate-session', { token: s.admin, body: { examIds: [s.os, s.db], roomType: 'classroom' } });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(r.data.stats.students, 20);
  assert.equal(r.data.stats.rooms, 1);
  assert.equal(r.data.stats.sameNeighbours, 0);
  assert.deepEqual(r.data.rooms[0].papers.map((p) => p.count), [10, 10]);

  const seats = [...await allocationsFor(s.os), ...await allocationsFor(s.db)];
  assert.equal(seats.length, 20);
  assert.equal(new Set(seats.map((a) => a.room.room_no)).size, 1);
  // Check the layout directly: no left or front neighbour writes the same paper.
  const paperAt = new Map(seats.map((a) => {
    const row = a.seatNumber.charCodeAt(0) - 65;
    const col = Number(a.seatNumber.slice(1)) - 1;
    return [row * 10 + col, a.exam.subjectCode];
  }));
  assert.equal(paperAt.size, 20, 'no seat used twice');
  for (const [i, code] of paperAt) {
    if (i % 10 > 0) assert.notEqual(paperAt.get(i - 1), code, `seat ${i} and its left neighbour`);
    if (i >= 10) assert.notEqual(paperAt.get(i - 10), code, `seat ${i} and the seat in front`);
  }
  s.room = seats[0].room._id;
});

test('running it again replaces the earlier seating instead of adding to it', async () => {
  const r = await call('POST', '/api/allocate-session', { token: s.admin, body: { examIds: [s.os, s.db], roomType: 'classroom' } });
  assert.equal(r.status, 201);
  assert.equal((await allocationsFor(s.os)).length, 10);
  assert.equal((await allocationsFor(s.db)).length, 10);
});

test('the invigilator of a mixed room sees students of both papers', async () => {
  // Faculty duty is recorded against one exam of the room (as the Faculty duty page does).
  await call('POST', '/api/faculty-allocations', {
    token: s.admin,
    body: { facultyName: 'Dr. One', facultyId: 'FAC001', role: 'invigilator', designation: 'faculty', email: 'one@example.com', exam: s.os, room: s.room },
  });
  s.fac = await srv.login('invigilator', 'FAC001', 'p1');
  const inv = (await call('GET', `/api/attendance/invigilator/FAC001?date=${DATE}&time=FN`, { token: s.fac })).data;
  assert.equal(inv.students.length, 20);
  assert.deepEqual(inv.papers.map((p) => p.subjectCode).sort(), ['CS301', 'CS302']);
  assert.deepEqual(inv.students.slice(0, 11).map((x) => x.seatNumber),
    ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10', 'B1'], 'seats in natural order');
  s.dbStudent = inv.students.find((x) => x.exam.subjectCode === 'CS302');
});

test('attendance for a student of the other paper is saved against their own exam', async () => {
  const r = await call('POST', '/api/attendance/mark-attendance', {
    token: s.fac,
    body: { studentId: s.dbStudent.student._id, examId: s.dbStudent.exam._id, roomId: s.room, status: 'absent', facultyId: 'FAC001', facultyName: 'Dr. One' },
  });
  assert.ok(r.status < 300, JSON.stringify(r.data));
  const inv = (await call('GET', `/api/attendance/invigilator/FAC001?date=${DATE}&time=FN`, { token: s.fac })).data;
  assert.equal(inv.summary.absentCount, 1);
  const counts = (await call('POST', '/api/send-mails/counts', { token: s.admin, body: { examDate: DATE, examTime: 'FN' } })).data;
  assert.ok(JSON.stringify(counts).includes('1'), JSON.stringify(counts));
});

test('the live board shows one room with both papers', async () => {
  const b = (await call('GET', `/api/exam-day/board?date=${DATE}&time=FN`, { token: s.admin })).data;
  assert.equal(b.summary.rooms, 1);
  assert.equal(b.rooms[0].students, 20);
  assert.equal(b.rooms[0].absent, 1);
  assert.deepEqual(b.rooms[0].exams.map((e) => e.subjectCode).sort(), ['CS301', 'CS302']);
});

test('uneven papers spread into a second room rather than sit same-paper students together', async () => {
  // CS24101 moves from OS to DB (9 OS, 11 DB).
  const osList = (await call('GET', `/api/registrations?examId=${s.os}`, { token: s.admin })).data;
  await call('DELETE', `/api/registrations/${osList.find((r) => r.student.regNo === 'cs24101')._id}`, { token: s.admin });
  await call('POST', '/api/students/bulk', { token: s.admin, body: [student('CS24101', 'CS302', 'DB')] });
  const r = await call('POST', '/api/allocate-session', { token: s.admin, body: { examIds: [s.os, s.db], roomType: 'classroom' } });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(r.data.stats.students, 20);
  assert.equal(r.data.stats.sameNeighbours, 0);
  assert.equal(r.data.stats.rooms, 2);
});

test('when there are not enough seats, nothing is changed', async () => {
  const before = (await allocationsFor(s.os)).length;
  const r = await call('POST', '/api/allocate-session', { token: s.admin, body: { examIds: [s.os, s.db], roomType: 'lab' } });
  assert.equal(r.status, 400);
  assert.equal((await allocationsFor(s.os)).length, before);
});
