// Hall tickets: what a student gets, and what an invigilator sees after
// scanning the QR code on one.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';
import { todayIn } from '../utils/dates.js';

const DAY = todayIn(); // invigilators can mark attendance only during the session
const NEXT_DAY = new Date(Date.parse(`${DAY}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
let srv;
const s = { exams: {}, rooms: {} };
const call = (...a) => srv.call(...a);
const post = async (path, body, token = s.admin) => {
  const r = await call('POST', path, { token, body });
  assert.ok(r.status < 300, `${path} ${r.status} ${JSON.stringify(r.data)}`);
  return r.data;
};
const addExam = async (subjectCode, date, time) => (await post('/api/exam-schedules', {
  date, time, subject: `Subject ${subjectCode}`, subjectCode, department: 'CSE', semester: '5', type: 'regular',
}))._id;
const ticket = async (token) => (await call('GET', '/api/hall-ticket', { token })).data;
const codeFor = async (token, subjectCode) => (await ticket(token)).exams.find((e) => e.subjectCode === subjectCode).code;
const scan = (code, { token = s.fac1, date = DAY, time = 'FN' } = {}) =>
  call('POST', '/api/attendance/scan', { token, body: { code, date, time } });

before(async () => {
  srv = await startServer({}, { clock: '10:00' });
  s.admin = await srv.login('admin', 'admin', 'admin');
  await post('/api/rooms/bulk', ['R1', 'R2'].map((room_no) => ({ room_no, floor_no: 1, block: 'BG', capacity: 10, room_type: 'classroom' })));
  for (const room of (await call('GET', '/api/rooms', { token: s.admin })).data) s.rooms[room.room_no] = room._id;
  for (const [role, userId] of [['student', 'S1'], ['student', 'S2'], ['student', 'S9'], ['invigilator', 'FAC001'], ['invigilator', 'FAC002'], ['invigilator', 'FAC003']]) {
    await srv.addUser(role, userId, userId, 'pw');
  }
  s.exams.past = await addExam('CS300', '2020-01-06', 'FN');
  s.exams.os = await addExam('CS301', DAY, 'FN');
  s.exams.db = await addExam('CS302', NEXT_DAY, 'FN');
  const row = (regNo, subjectCode, examDate) => ({ name: `Name ${regNo}`, regNo, department: 'CSE', semester: '5', email: '', examDate, subject: '', subjectCode });
  await post('/api/students/bulk', [
    row('S1', 'CS300', '2020-01-06'), row('S1', 'CS301', DAY), row('S1', 'CS302', NEXT_DAY), row('S2', 'CS301', DAY),
  ]);
  await post('/api/allocate-seats', { examId: s.exams.os, roomType: 'classroom' });
  const seat = (await call('GET', `/api/allocations?examId=${s.exams.os}`, { token: s.admin })).data[0];
  s.seatRoom = seat.room._id;
  s.otherRoom = Object.values(s.rooms).find((id) => id !== s.seatRoom);
  for (const [facultyId, room] of [['FAC001', s.seatRoom], ['FAC002', s.otherRoom]]) {
    await srv.db.collection('facultyallocations').insertOne({
      facultyId, facultyName: facultyId, designation: 'faculty', role: 'invigilator', email: 'f@example.com',
      exam: new srv.db.base.Types.ObjectId(s.exams.os), room: new srv.db.base.Types.ObjectId(room),
    });
  }
  s.s1 = await srv.login('student', 'S1', 'pw');
  s.s2 = await srv.login('student', 'S2', 'pw');
  s.fac1 = await srv.login('invigilator', 'FAC001', 'pw');
  s.fac2 = await srv.login('invigilator', 'FAC002', 'pw');
  s.fac3 = await srv.login('invigilator', 'FAC003', 'pw');
});
after(async () => { await srv?.stop(); });

test('a hall ticket lists the student\'s coming exams with a different code for each', async () => {
  const t = await ticket(s.s1);
  assert.equal(t.student.regNo, 's1');
  assert.deepEqual(t.exams.map((e) => e.subjectCode), ['CS301', 'CS302'], 'past exams are left out');
  assert.equal(t.exams[0].seat.seatNumber, 'A1');
  assert.ok(t.exams[0].seat.room_no);
  assert.equal(t.exams[1].seat, null, 'no seat allocated yet');
  assert.notEqual(t.exams[0].code, t.exams[1].code);
});

test('only a student with a record can get a hall ticket', async () => {
  assert.equal((await call('GET', '/api/hall-ticket')).status, 401);
  assert.equal((await call('GET', '/api/hall-ticket', { token: s.admin })).status, 403);
  assert.equal((await call('GET', '/api/hall-ticket', { token: s.fac1 })).status, 403);
  const s9 = await srv.login('student', 'S9', 'pw');
  assert.equal((await call('GET', '/api/hall-ticket', { token: s9 })).status, 404);
});

test('scanning shows who the student is without marking them', async () => {
  const r = await scan(await codeFor(s.s1, 'CS301'));
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.student.regNo, 's1');
  assert.equal(r.data.student.name, 'Name S1');
  assert.equal(r.data.exam.subjectCode, 'CS301');
  assert.equal(r.data.seatNumber, 'A1');
  assert.equal(r.data.attendance, null);
  assert.equal(await srv.db.collection('attendances').countDocuments(), 0);
});

test('a scan says when attendance is already recorded', async () => {
  const code = await codeFor(s.s1, 'CS301');
  const { student, exam } = (await scan(code)).data;
  await post('/api/attendance/mark-attendance', {
    studentId: student._id, examId: exam._id, roomId: s.seatRoom, status: 'present', facultyId: 'FAC001', facultyName: 'FAC001',
  }, s.fac1);
  const again = await scan(code);
  assert.equal(again.data.attendance.status, 'present');
  assert.ok(again.data.attendance.markedAt);
});

test('a changed, made-up or missing code is refused', async () => {
  const mine = (await codeFor(s.s1, 'CS301')).split('.');
  const other = (await codeFor(s.s2, 'CS301')).split('.');
  // S1's code with S2's student id put in.
  const swapped = [mine[0], other[1], mine[2], mine[3]].join('.');
  for (const code of [swapped, mine.slice(0, 3).join('.'), 'hello', 'https://example.com', '', undefined, { $ne: null }, 42]) {
    const r = await scan(code);
    assert.equal(r.status, 400, JSON.stringify(code));
    assert.match(r.data.message, /not a valid/i);
  }
});

test('a ticket for another session is refused and names its own session', async () => {
  const r = await scan(await codeFor(s.s1, 'CS302'));
  assert.equal(r.status, 409);
  assert.match(r.data.message, new RegExp(`CS302.*${NEXT_DAY}.*FN`));
});

test('a student in the wrong room is told the right one', async () => {
  const r = await scan(await codeFor(s.s2, 'CS301'), { token: s.fac2 });
  assert.equal(r.status, 409);
  const seat = (await ticket(s.s2)).exams[0].seat;
  assert.ok(r.data.message.includes(seat.room_no), r.data.message);
  assert.ok(r.data.message.includes(seat.seatNumber), r.data.message);
});

test('only an invigilator on duty in that session can scan', async () => {
  const code = await codeFor(s.s1, 'CS301');
  assert.equal((await scan(code, { token: s.fac3 })).status, 403);
  assert.equal((await scan(code, { token: s.s1 })).status, 403);
  assert.equal((await scan(code, { token: s.admin })).status, 403);
});

test('an old ticket still works after the room is changed', async () => {
  const code = await codeFor(s.s1, 'CS301');
  const oid = (id) => new srv.db.base.Types.ObjectId(id);
  const move = async (to) => {
    await srv.db.collection('seatallocations').updateMany({ exam: oid(s.exams.os) }, { $set: { room: oid(to) } });
    await srv.db.collection('facultyallocations').updateOne({ facultyId: 'FAC001' }, { $set: { room: oid(to) } });
  };
  await move(s.otherRoom);
  const r = await scan(code);
  await move(s.seatRoom);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.room._id, s.otherRoom);
});

test('a code stops working when the registration is removed', async () => {
  const code = await codeFor(s.s2, 'CS301');
  assert.equal((await scan(code)).status, 200);
  const reg = (await call('GET', `/api/registrations?examId=${s.exams.os}`, { token: s.admin })).data.find((r) => r.student.regNo === 's2');
  assert.equal((await call('DELETE', `/api/registrations/${reg._id}`, { token: s.admin })).status, 200);
  const r = await scan(code);
  assert.equal(r.status, 404);
  assert.match(r.data.message, /not registered/i);
});

test('the student page gets everything in one request, and only for that student', async () => {
  const { status, data } = await call('GET', '/api/my-exams', { token: s.s1 });
  assert.equal(status, 200);
  assert.equal(data.student.regNo, 's1');
  assert.deepEqual(data.registrations.map((r) => r.exam.subjectCode).sort(), ['CS300', 'CS301', 'CS302']);
  assert.equal(data.seats.length, 1);
  assert.equal(data.seats[0].exam.subjectCode, 'CS301');
  assert.ok(data.seats[0].room.room_no);
  assert.ok(!JSON.stringify(data).includes('Name S2'), 'no other student is sent');
});

test('only a student with a record can use the student page request', async () => {
  assert.equal((await call('GET', '/api/my-exams')).status, 401);
  assert.equal((await call('GET', '/api/my-exams', { token: s.admin })).status, 403);
  assert.equal((await call('GET', '/api/my-exams', { token: s.fac1 })).status, 403);
  const s9 = await srv.login('student', 'S9', 'pw');
  assert.equal((await call('GET', '/api/my-exams', { token: s9 })).status, 404);
});

test('faculty duties can be limited to one faculty member', async () => {
  const mine = (await call('GET', '/api/faculty-allocations?facultyId=FAC001', { token: s.fac1 })).data;
  assert.deepEqual(mine.map((d) => d.facultyId), ['FAC001']);
  const all = (await call('GET', '/api/faculty-allocations', { token: s.admin })).data;
  assert.equal(all.length, 2);
});
