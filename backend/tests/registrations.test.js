// One student can register for many exams: uploads, clash checks, seating,
// removing a registration, and moving data from the older one-exam format.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { runScript, startServer } from './helpers.js';

const DAY1 = '2026-12-21';
const DAY2 = '2026-12-23';
let srv;
const s = { exams: {} };
const call = (...a) => srv.call(...a);

const addExam = async (subjectCode, date, time, extra = {}) => {
  const r = await call('POST', '/api/exam-schedules', {
    token: s.admin,
    body: { date, time, subject: `Subject ${subjectCode}`, subjectCode, department: 'CSE', semester: '5', type: 'regular', ...extra },
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  return r.data._id;
};
const row = (regNo, subjectCode, examDate, extra = {}) =>
  ({ name: `Name ${regNo}`, regNo, department: 'CSE', semester: '5', email: `${regNo}@example.com`, examDate, subject: '', subjectCode, ...extra });
const upload = async (...rows) => (await call('POST', '/api/students/bulk', { token: s.admin, body: rows })).data;
const registered = async (examId) =>
  (await call('GET', `/api/registrations?examId=${examId}`, { token: s.admin })).data.map((r) => r.student.regNo);
const allocate = (examId) => call('POST', '/api/allocate-seats', { token: s.admin, body: { examId, roomType: 'classroom' } });

before(async () => {
  srv = await startServer();
  s.admin = await srv.login('admin', 'admin', 'admin');
  await call('POST', '/api/rooms/bulk', {
    token: s.admin,
    body: ['R1', 'R2', 'R3'].map((room_no) => ({ room_no, floor_no: 1, block: 'BG', capacity: 10, room_type: 'classroom' })),
  });
  for (const [role, userId] of [['student', 'S1'], ['student', 'S2'], ['invigilator', 'FAC001']]) {
    await srv.addUser(role, userId, userId, 'pw');
  }
  s.exams.os = await addExam('CS301', DAY1, 'FN');
  s.exams.db = await addExam('CS302', DAY2, 'FN');
  s.exams.cn = await addExam('CS303', DAY1, 'FN');
  s.exams.lab1 = await addExam('CS350', DAY2, 'FN');
  s.exams.lab2 = await addExam('CS350', DAY2, 'AN');
  s.exams.old = await addExam('MA201', DAY2, 'AN', { semester: '3', type: 'supply' });
});
after(async () => { await srv?.stop(); });

test('one upload registers a student for several exams', async () => {
  const r = await upload(row('S1', 'CS301', DAY1), row('S1', 'CS302', DAY2), row('S2', 'CS301', DAY1));
  assert.deepEqual(r.registrations, { added: 3, alreadyRegistered: 0, notRegistered: 0 });
  assert.deepEqual(await registered(s.exams.os), ['s1', 's2']);
  assert.deepEqual(await registered(s.exams.db), ['s1']);
  assert.equal((await call('GET', '/api/students', { token: s.admin })).data.length, 2, 'each student is stored once');
});

test('uploading the same rows again adds nothing', async () => {
  const r = await upload(row('S1', 'CS301', DAY1), row('S1', 'CS302', DAY2));
  assert.deepEqual(r.registrations, { added: 0, alreadyRegistered: 2, notRegistered: 0 });
});

test('a row whose exam does not exist is reported with its row number', async () => {
  const r = await upload(row('S2', 'CS302', DAY2), row('S2', 'CS999', DAY2));
  assert.deepEqual(r.registrations, { added: 1, alreadyRegistered: 0, notRegistered: 1 });
  assert.equal(r.errors.registration[0].index, 1);
  assert.match(r.errors.registration[0].error, /CS999.*2026-12-23/);
});

test('a second exam in the same session is refused', async () => {
  const r = await upload(row('S1', 'CS303', DAY1));
  assert.equal(r.registrations.notRegistered, 1);
  assert.match(r.errors.registration[0].error, /lready registered for CS301/);
  assert.deepEqual(await registered(s.exams.cn), []);
});

test('a paper held in both sessions needs a time', async () => {
  const unclear = await upload(row('S3', 'CS350', DAY2));
  assert.match(unclear.errors.registration[0].error, /FN or AN/);
  const clear = await upload(row('S3', 'CS350', DAY2, { time: 'AN' }));
  assert.equal(clear.registrations.added, 1);
  assert.deepEqual(await registered(s.exams.lab2), ['s3']);
});

test('a supply paper from another semester does not change the student\'s semester', async () => {
  const r = await upload(row('S1', 'MA201', DAY2, { semester: '3', type: 'supply' }));
  assert.equal(r.registrations.added, 1, JSON.stringify(r));
  const s1 = (await call('GET', '/api/students', { token: s.admin })).data.find((x) => x.regNo === 's1');
  assert.equal(s1.semester, '5');
});

test('seats are allocated from registrations, and the student sees every exam', async () => {
  for (const id of [s.exams.os, s.exams.db]) {
    const r = await allocate(id);
    assert.equal(r.status, 201, JSON.stringify(r.data));
    assert.equal(r.data.allocations.length, 2);
  }
  const token = await srv.login('student', 'S1', 'pw');
  const seats = (await call('GET', '/api/allocations', { token })).data;
  assert.deepEqual(seats.map((a) => a.exam.subjectCode).sort(), ['CS301', 'CS302']);
  // Registered exams are listed even before seats exist (MA201 has none yet).
  const mine = (await call('GET', '/api/registrations', { token })).data;
  assert.deepEqual(mine.map((r) => r.exam.subjectCode), ['CS301', 'CS302', 'MA201']);
});

test('students see only their own registrations and invigilators see none', async () => {
  const s2 = await srv.login('student', 'S2', 'pw');
  const list = (await call('GET', `/api/registrations?examId=${s.exams.old}`, { token: s2 })).data;
  assert.deepEqual(list.map((r) => r.exam.subjectCode), ['CS301', 'CS302']);
  const fac = await srv.login('invigilator', 'FAC001', 'pw');
  assert.equal((await call('GET', '/api/registrations', { token: fac })).status, 403);
  assert.equal((await call('GET', '/api/registrations')).status, 401);
});

test('seating is refused when moving an exam makes two of a student\'s exams clash', async () => {
  await call('PUT', `/api/exam-schedules/${s.exams.old}`, { token: s.admin, body: { time: 'FN' } });
  const r = await allocate(s.exams.old);
  assert.equal(r.status, 400);
  assert.match(r.data.message, /S1 \(CS302, MA201\)/);
  const mixed = await call('POST', '/api/allocate-session', { token: s.admin, body: { examIds: [s.exams.db, s.exams.old], roomType: 'classroom' } });
  assert.equal(mixed.status, 400);
  assert.match(mixed.data.message, /S1 \(CS302, MA201\)/);
  await call('PUT', `/api/exam-schedules/${s.exams.old}`, { token: s.admin, body: { time: 'AN' } });
  assert.equal((await allocate(s.exams.old)).status, 201);
});

test('removing a registration frees the seat; only the admin can do it', async () => {
  const find = async () => (await call('GET', `/api/registrations?examId=${s.exams.db}`, { token: s.admin })).data.find((r) => r.student.regNo === 's2');
  const reg = await find();
  const student = await srv.login('student', 'S2', 'pw');
  assert.equal((await call('DELETE', `/api/registrations/${reg._id}`, { token: student })).status, 403);

  assert.equal((await call('DELETE', `/api/registrations/${reg._id}`, { token: s.admin })).status, 200);
  assert.deepEqual(await registered(s.exams.db), ['s1']);
  const seats = (await call('GET', `/api/allocations?examId=${s.exams.db}`, { token: s.admin })).data;
  assert.deepEqual(seats.map((a) => a.student.regNo), ['s1']);
});

test('a registration with attendance cannot be removed', async () => {
  const [reg] = (await call('GET', `/api/registrations?examId=${s.exams.os}`, { token: s.admin })).data;
  const [seat] = (await call('GET', `/api/allocations?examId=${s.exams.os}`, { token: s.admin })).data;
  const marked = await call('POST', '/api/attendance/mark-attendance', {
    token: s.admin,
    body: { studentId: reg.student._id, examId: s.exams.os, roomId: seat.room._id, status: 'present', facultyId: 'FAC001', facultyName: 'Dr. One' },
  });
  assert.ok(marked.status < 300, JSON.stringify(marked.data));
  assert.equal((await call('DELETE', `/api/registrations/${reg._id}`, { token: s.admin })).status, 409);
  assert.ok((await registered(s.exams.os)).includes(reg.student.regNo));
});

test('the migration script registers students stored in the older format', async () => {
  const students = srv.db.collection('students');
  const old = (regNo, subjectCode) => ({
    name: regNo, regNo, department: 'CSE', semester: '5', examDate: new Date(`${DAY1}T00:00:00Z`), subject: 'x', subjectCode, isActive: true,
  });
  await students.insertMany([old('m1', 'CS303'), old('m2', 'CS303'), old('m3', 'GONE1')]);
  // m1 also has a seat in an exam its record no longer mentions.
  const m1 = await students.findOne({ regNo: 'm1' });
  const osSeat = await srv.db.collection('seatallocations').findOne({});
  const dbSeat = await srv.db.collection('seatallocations').findOne({ seatNumber: 'A1' });
  const { ObjectId } = srv.db.base.Types;
  await srv.db.collection('seatallocations').insertOne({ student: m1._id, exam: new ObjectId(s.exams.db), room: (dbSeat ?? osSeat).room, seatNumber: 'A9' });

  const run = () => runScript('scripts/migrateRegistrations.js', { MONGODB_URI: srv.mongoUri });
  const first = await run();
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /3 registrations added/);
  assert.match(first.stdout, /m3/);
  assert.deepEqual(await registered(s.exams.cn), ['m1', 'm2']);
  assert.ok((await registered(s.exams.db)).includes('m1'));
  assert.match((await run()).stdout, /0 registrations added/, 'safe to run twice');
});
