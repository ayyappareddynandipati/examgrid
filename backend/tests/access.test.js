// Who may read and change what: invigilators work only with the students in their
// own room and session, while attendance is open; students see no duties or staff emails.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';
import { todayIn } from '../utils/dates.js';

const TODAY = todayIn('Asia/Kolkata');
const addDays = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const PASSWORD = 'test-pass';

let srv;
const s = { exams: {}, seats: {} };
const call = (...a) => srv.call(...a);
const post = async (path, body, token = s.admin) => {
  const r = await call('POST', path, { token, body });
  assert.ok(r.status < 300, `${path} ${r.status} ${JSON.stringify(r.data)}`);
  return r.data;
};
const mark = (token, seat, extra = {}) => call('POST', '/api/attendance/mark-attendance', {
  token,
  body: {
    studentId: seat.student._id, examId: seat.exam._id, roomId: seat.room._id, status: 'absent',
    facultyId: 'FAC001', facultyName: 'Dr. One', ...extra,
  },
});
const report = (token, seat) => call('POST', '/api/attendance/report-malpractice', {
  token,
  body: {
    studentId: seat.student._id, examId: seat.exam._id, roomId: seat.room._id, description: 'Phone found',
    facultyId: 'FAC001', facultyName: 'Dr. One',
  },
});
const saved = () => srv.db.collection('attendances').countDocuments();

before(async () => {
  srv = await startServer({}, { clock: '10:00' });
  s.admin = await srv.login('admin', 'admin', 'admin');
  for (const [role, id] of [['invigilator', 'FAC001'], ['invigilator', 'FAC002'], ['student', 'S1']]) {
    await srv.addUser(role, id, id, PASSWORD);
  }
  await post('/api/rooms/bulk', [
    { room_no: 'R1', floor_no: 1, block: 'BG', capacity: 2, room_type: 'classroom' },
    { room_no: 'R2', floor_no: 1, block: 'BG', capacity: 3, room_type: 'classroom' },
  ]);

  // Own room today, another room today, own room yesterday and own room tomorrow.
  for (const [key, date, regNos, duty] of [
    ['CS301', TODAY, ['S1', 'S2'], ['FAC001', 'Dr. One']],
    ['CS302', TODAY, ['S3'], ['FAC002', 'Dr. Two']],
    ['CS300', addDays(-1), ['S1'], ['FAC001', 'Dr. One']],
    ['CS303', addDays(1), ['S1'], ['FAC001', 'Dr. One']],
  ]) {
    const exam = (await post('/api/exam-schedules', {
      date, time: 'FN', subject: key, subjectCode: key, department: 'CSE', semester: '5', type: 'regular',
    }))._id;
    await post('/api/students/bulk', regNos.map((regNo) => ({
      name: `Name ${regNo}`, regNo, department: 'CSE', semester: '5', email: `${regNo}@example.com`, examDate: date, subjectCode: key,
    })));
    await post('/api/allocate-seats', { examId: exam, roomType: 'classroom' });
    s.exams[key] = exam;
    s.seats[key] = (await call('GET', `/api/allocations?examId=${exam}`, { token: s.admin })).data;
    // A lab technician is listed first: the student must still be told the invigilator's name.
    for (const [facultyId, facultyName, designation] of [
      [`LAB-${key}`, 'Mr. Lab', 'lab technician'], [...duty, 'faculty'],
    ]) {
      await post('/api/faculty-allocations', {
        facultyId, facultyName, designation, role: 'invigilator', email: `${facultyId}@staff.example.com`,
        exam, room: s.seats[key][0].room._id,
      });
    }
  }
  s.fac1 = await srv.login('invigilator', 'FAC001', PASSWORD);
  s.student = await srv.login('student', 'S1', PASSWORD);
});
after(async () => { await srv?.stop(); });

// ---------- marking ----------

test('an invigilator cannot mark or report a student in another room', async () => {
  const [other] = s.seats.CS302;
  assert.equal((await mark(s.fac1, other)).status, 403);
  // Naming their own room does not help: the student's real seat decides.
  assert.equal((await mark(s.fac1, other, { roomId: s.seats.CS301[0].room._id })).status, 403);
  assert.equal((await report(s.fac1, other)).status, 403);
  assert.equal(await saved(), 0);
});

test('an invigilator cannot mark or report on any day but the exam day', async () => {
  for (const key of ['CS300', 'CS303']) {
    for (const r of [await mark(s.fac1, s.seats[key][0]), await report(s.fac1, s.seats[key][0])]) {
      assert.equal(r.status, 400, key);
      assert.match(r.data.message, /^Attendance (opens|closed) at/);
    }
  }
  assert.equal(await saved(), 0);
});

test('an invigilator cannot mark a student who has no seat in that exam', async () => {
  const [other] = s.seats.CS302;
  const r = await mark(s.fac1, { student: other.student, exam: s.seats.CS301[0].exam, room: s.seats.CS301[0].room });
  assert.equal(r.status, 403);
  assert.equal(await saved(), 0);
});

test('ids that are not ids are refused', async () => {
  assert.equal((await mark(s.fac1, s.seats.CS301[0], { studentId: { $ne: null } })).status, 400);
  assert.equal((await mark(s.fac1, s.seats.CS301[0], { examId: 'x' })).status, 400);
});

test('an invigilator can mark and report only from 30 minutes before the session until it ends', async () => {
  const [seat] = s.seats.CS301;
  const both = async () => [await mark(s.fac1, seat), await report(s.fac1, seat)];
  for (const [clock, message] of [
    ['01:30', 'Attendance opens at 8:30 AM, 30 minutes before the exam'],
    ['08:29', 'Attendance opens at 8:30 AM, 30 minutes before the exam'],
    ['12:00', 'Attendance closed at 12:00 PM. Ask the exam cell to change it.'],
  ]) {
    await srv.setClock(clock);
    for (const r of await both()) assert.deepEqual([r.status, r.data.message], [400, message], clock);
  }
  assert.equal(await saved(), 0);

  for (const clock of ['08:30', '11:58']) {
    await srv.setClock(clock);
    for (const r of await both()) assert.equal(r.status, 200, `${clock} ${JSON.stringify(r.data)}`);
  }
  await srv.db.collection('attendances').deleteMany({});
  await srv.setClock('10:00');
});

test('asking the exam cell for help works before attendance opens', async () => {
  await srv.setClock('01:30');
  const r = await call('POST', '/api/exam-day/alerts', { token: s.fac1, body: { date: TODAY, time: 'FN', type: 'other', note: 'Room locked' } });
  assert.ok(r.status < 300, JSON.stringify(r.data));
  await srv.setClock('10:00');
});

test('while attendance is open an invigilator marks and reports the students in their own room', async () => {
  const [seat] = s.seats.CS301;
  const marked = await mark(s.fac1, seat, { facultyName: 'Somebody Else' });
  assert.equal(marked.status, 200, JSON.stringify(marked.data));
  assert.equal(marked.data.attendance.invigilator.facultyName, 'Dr. One', 'the name comes from the duty, not the request');
  assert.equal((await report(s.fac1, seat)).status, 200);
});

test('the admin can mark and report on any day and in any room', async () => {
  for (const key of ['CS300', 'CS302', 'CS303']) {
    assert.equal((await mark(s.admin, s.seats[key][0])).status, 200, key);
    assert.equal((await report(s.admin, s.seats[key][0])).status, 200, key);
  }
});

// ---------- reading ----------

test('an invigilator cannot list all students or all seats', async () => {
  const id = s.seats.CS302[0].student._id;
  for (const path of ['/api/students', `/api/students/${id}`, '/api/students/stats', '/api/students/by-dept-sem',
    '/api/allocations', `/api/allocations?examId=${s.exams.CS302}`]) {
    assert.equal((await call('GET', path, { token: s.fac1 })).status, 403, path);
  }
});

test('an invigilator sees only their own duties, whatever they ask for', async () => {
  for (const query of ['', '?facultyId=FAC002', `?examId=${s.exams.CS302}`]) {
    const list = (await call('GET', `/api/faculty-allocations${query}`, { token: s.fac1 })).data;
    assert.ok(list.every((d) => d.facultyId === 'FAC001'), query);
  }
  const all = (await call('GET', '/api/faculty-allocations', { token: s.admin })).data;
  const own = all.find((d) => d.facultyId === 'FAC001');
  const other = all.find((d) => d.facultyId === 'FAC002');
  assert.equal((await call('GET', `/api/faculty-allocations/${own._id}`, { token: s.fac1 })).status, 200);
  assert.equal((await call('GET', `/api/faculty-allocations/${other._id}`, { token: s.fac1 })).status, 404);
});

test('the room list for an invigilator leaves out student emails', async () => {
  const hall = (await call('GET', `/api/attendance/invigilator/FAC001?date=${TODAY}&time=FN`, { token: s.fac1 })).data;
  assert.equal(hall.students.length, 2);
  assert.ok(hall.students[0].student.regNo && hall.students[0].student.name);
  const reports = (await call('GET', '/api/attendance/report/FAC001', { token: s.fac1 })).data;
  assert.ok(reports.length > 0);
  assert.ok(!JSON.stringify([hall, reports]).includes('@example.com'));
});

// ---------- students ----------

test('a student cannot read duties', async () => {
  const [duty] = (await call('GET', '/api/faculty-allocations', { token: s.admin })).data;
  for (const path of ['/api/faculty-allocations', '/api/faculty-allocations?facultyId=FAC001', `/api/faculty-allocations/${duty._id}`]) {
    assert.equal((await call('GET', path, { token: s.student })).status, 403, path);
  }
});

test('a student is told only the name of their own invigilator', async () => {
  const { data } = await call('GET', '/api/my-exams', { token: s.student });
  const seat = data.seats.find((x) => x.exam.subjectCode === 'CS301');
  assert.deepEqual(seat.invigilator, { facultyName: 'Dr. One' });
  const text = JSON.stringify(data);
  for (const secret of ['FAC001', 'staff.example.com', 'Dr. Two']) assert.ok(!text.includes(secret), secret);
});
