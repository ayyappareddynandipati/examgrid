// End-to-end API tests: starts the real server against a throwaway in-memory
// MongoDB and checks logins, access rules, uploads and seat allocation.
// Run with: npm test   (the first run downloads a MongoDB binary, ~100 MB)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';

const DATE = '2026-12-21';
let srv;
// Shared state, filled in as the tests run (they run in order).
const s = {};
const call = (...a) => srv.call(...a);
const login = (...a) => srv.login(...a);

before(async () => { srv = await startServer(); });
after(async () => { await srv?.stop(); });

// ---------- logins ----------

test('health check is public', async () => {
  assert.equal((await call('GET', '/api/health')).status, 200);
});

test('admin can log in', async () => {
  s.admin = await login('admin', 'admin', 'admin');
  assert.ok(s.admin, 'no token returned');
});

test('wrong password is rejected', async () => {
  const r = await call('POST', '/api/auth/login', { body: { role: 'admin', userId: 'admin', password: 'wrong' } });
  assert.equal(r.status, 401);
});

test('protected routes need a login', async () => {
  for (const [m, p] of [
    ['GET', '/api/students'], ['GET', '/api/rooms'], ['GET', '/api/allocations'],
    ['POST', '/api/send-mails/counts'], ['POST', '/api/auth/add'], ['GET', '/api/attendance/invigilator/FAC001'],
  ]) {
    assert.equal((await call(m, p, { body: {} })).status, 401, `${m} ${p}`);
  }
});

test('a forged token is rejected', async () => {
  assert.equal((await call('GET', '/api/rooms', { token: 'abc.def.ghi' })).status, 401);
});

// ---------- admin sets up an exam ----------

test('admin adds users', async () => {
  for (const body of [
    { role: 'invigilator', userId: 'FAC001', name: 'Dr. One' },
    { role: 'invigilator', userId: 'FAC002', name: 'Dr. Two' },
    { role: 'student', userId: 'CS24001', name: 'Aarav' },
  ]) {
    const added = await call('POST', '/api/auth/add', { token: s.admin, body: { ...body, password: 'first-pass' } });
    assert.ok(added.status < 300, body.userId);
    const changed = await call('POST', '/api/auth/change-password', {
      body: { role: body.role, userId: body.userId, currentPassword: 'first-pass', newPassword: 'own-password' },
    });
    assert.equal(changed.status, 200, body.userId);
  }
});

test('admin creates a room', async () => {
  const r = await call('POST', '/api/rooms', {
    token: s.admin,
    body: { room_no: 'A101', floor_no: 1, block: 'BG', capacity: 30, room_type: 'classroom' },
  });
  assert.ok(r.status < 300, JSON.stringify(r.data));
});

test('room bulk upload accepts ground floor and "Drawing Hall"', async () => {
  const r = await call('POST', '/api/rooms/bulk', {
    token: s.admin,
    body: [
      { room_no: 'G001', floor_no: 0, block: 'BG', capacity: 20, room_type: 'classroom' },
      { room_no: 'DH1', floor_no: 2, block: 'BG', capacity: 40, room_type: 'Drawing Hall' },
    ],
  });
  assert.ok(r.status < 300, JSON.stringify(r.data));
  const rooms = (await call('GET', '/api/rooms', { token: s.admin })).data;
  assert.equal(rooms.find((x) => x.room_no === 'G001')?.floor_no, 0);
  assert.equal(rooms.find((x) => x.room_no === 'DH1')?.room_type, 'drawinghall');
});

test('room numbers that differ only in capitals or spaces are the same room', async () => {
  const token = s.admin;
  const room = (room_no, floor_no = 0) => ({ room_no, floor_no, block: 'BG', capacity: 20, room_type: 'classroom' });
  const rooms = async () => (await call('GET', '/api/rooms', { token })).data;
  const before = await rooms();

  for (const same of ['g001', ' G001 ']) {
    const r = await call('POST', '/api/rooms', { token, body: room(same) });
    assert.deepEqual([r.status, r.data.message], [400, 'Room number already exists'], same);
  }
  const a101 = before.find((r) => r.room_no === 'A101');
  const renamed = await call('PUT', `/api/rooms/${a101._id}`, { token, body: { room_no: 'g001' } });
  assert.deepEqual([renamed.status, renamed.data.message], [400, 'Room number already exists']);

  // A101 exists already; Z101 is new but is in the file twice.
  const upload = await call('POST', '/api/rooms/bulk', { token, body: [room('a101'), room('Z101'), room(' z101')] });
  assert.equal(upload.status, 201);
  assert.deepEqual([upload.data.rooms.map((r) => r.room_no), upload.data.skipped, upload.data.duplicates], [['Z101'], 2, ['A101', 'Z101']]);

  // Saved in capitals, on create and on update.
  const z101 = upload.data.rooms[0]._id;
  assert.equal((await call('PUT', `/api/rooms/${z101}`, { token, body: { room_no: ' z102 ' } })).data.room_no, 'Z102');
  const kept = await call('PUT', `/api/rooms/${z101}`, { token, body: { capacity: 25 } });
  assert.deepEqual([kept.data.room_no, kept.data.capacity], ['Z102', 25]);

  await srv.db.collection('rooms').deleteOne({ room_no: 'Z102' });
  assert.equal((await rooms()).length, before.length);
});

test('an upload with "A101" and "a101" saves only one', async () => {
  const saved = await srv.db.collection('rooms').findOneAndDelete({ room_no: 'A101' });
  const body = ['A101', 'a101'].map((room_no) => ({ room_no, floor_no: 1, block: 'BG', capacity: 30, room_type: 'classroom' }));
  const r = await call('POST', '/api/rooms/bulk', { token: s.admin, body });
  assert.deepEqual([r.status, r.data.rooms.length, r.data.skipped, r.data.duplicates], [201, 1, 1, ['A101']]);
  assert.equal(await srv.db.collection('rooms').countDocuments({ room_no: /^a101$/i }), 1);
  await srv.db.collection('rooms').deleteOne({ room_no: 'A101' });
  await srv.db.collection('rooms').insertOne(saved);
});

test('a floor below the ground floor is refused', async () => {
  const token = s.admin;
  const room = { room_no: 'N1', floor_no: -2, block: 'BG', capacity: 20, room_type: 'classroom' };
  const g001 = (await call('GET', '/api/rooms', { token })).data.find((r) => r.room_no === 'G001');
  for (const [method, url, body] of [
    ['POST', '/api/rooms', room], ['POST', '/api/rooms/bulk', [room]], ['PUT', `/api/rooms/${g001._id}`, { floor_no: -2 }],
  ]) {
    const r = await call(method, url, { token, body });
    assert.equal(r.status, 400, `${method} ${url}`);
    assert.match(r.data.message, /floor must be 0/i);
  }
});

test('admin creates two exams in the same session', async () => {
  const os = await call('POST', '/api/exam-schedules', {
    token: s.admin,
    body: { date: DATE, time: 'FN', subject: 'OS', subjectCode: 'CS301', department: 'CS', semester: '5', type: 'regular' },
  });
  const db = await call('POST', '/api/exam-schedules', {
    token: s.admin,
    body: { date: DATE, time: 'FN', subject: 'DB', subjectCode: 'CS302', department: 'CS', semester: '5', type: 'regular' },
  });
  assert.ok(os.status < 300 && db.status < 300, JSON.stringify([os.data, db.data]));
  s.examId = os.data?._id || os.data?.exam?._id;
  s.otherExamId = db.data?._id || db.data?.exam?._id;
  assert.ok(s.examId && s.otherExamId);
});

test('exam bulk upload stores dates as UTC midnight (works without a replica set)', async () => {
  const r = await call('POST', '/api/exam-schedules/bulk', {
    token: s.admin,
    body: [
      { date: '2026-12-22', time: 'FN', subject: 'X', subjectCode: 'CS901', department: 'CSE', semester: '5' },
      { date: 46378, time: 'AN', subject: 'Y', subjectCode: 'CS902', department: 'CSE', semester: '5' },
    ],
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const all = (await call('GET', '/api/exam-schedules', { token: s.admin })).data;
  assert.equal(all.find((e) => e.subjectCode === 'CS901')?.date, '2026-12-22T00:00:00.000Z');
  assert.equal(all.find((e) => e.subjectCode === 'CS902')?.date, '2026-12-22T00:00:00.000Z');
});

test('admin uploads students', async () => {
  const r = await call('POST', '/api/students/bulk', {
    token: s.admin,
    body: [
      { name: 'Aarav', regNo: 'CS24001', department: 'CS', semester: '5', examDate: DATE, subject: 'OS', subjectCode: 'CS301' },
      { name: 'Priya', regNo: 'CS24002', department: 'CS', semester: '5', examDate: DATE, subject: 'OS', subjectCode: 'CS301' },
    ],
  });
  assert.ok(r.status < 300, JSON.stringify(r.data).slice(0, 300));
});

test('"Conflicting Exams" leaves out the exam being allocated', async () => {
  const r = await call('GET', `/api/room-availability?date=${DATE}&time=FN&examId=${s.examId}`, { token: s.admin });
  assert.equal(r.status, 200);
  const codes = r.data.conflictingExams.map((e) => e.subjectCode);
  assert.deepEqual(codes, ['CS302']);
});

test('admin allocates seats', async () => {
  const r = await call('POST', '/api/allocate-seats', { token: s.admin, body: { examId: s.examId, roomType: 'classroom' } });
  assert.ok(r.status < 300, JSON.stringify(r.data).slice(0, 300));
  assert.equal(r.data.allocations.length, 2);
  s.usedRoom = r.data.allocations[0].room?.room_no ?? r.data.allocations[0].room;
});

test('a room used by one exam shows as occupied for the other exam in that session', async () => {
  const other = (await call('GET', `/api/room-availability?date=${DATE}&time=FN&examId=${s.otherExamId}`, { token: s.admin })).data;
  assert.equal(other.occupiedRooms.count, 1);
  assert.deepEqual(other.conflictingExams.map((e) => e.subjectCode), ['CS301']);
  // ...but not for the exam that holds it, so it can be re-allocated.
  const self = (await call('GET', `/api/room-availability?date=${DATE}&time=FN&examId=${s.examId}`, { token: s.admin })).data;
  assert.equal(self.occupiedRooms.count, 0);
});

test('admin sees all students', async () => {
  assert.equal((await call('GET', '/api/students', { token: s.admin })).data.length, 2);
});

// ---------- student ----------

test('student sees only their own record and seat', async () => {
  s.student = await login('student', 'CS24001', 'own-password');
  assert.ok(s.student);
  const mine = (await call('GET', '/api/students', { token: s.student })).data;
  assert.deepEqual(mine.map((x) => x.regNo), ['cs24001']);
  const seats = (await call('GET', '/api/allocations', { token: s.student })).data;
  assert.deepEqual(seats.map((x) => x.student.regNo), ['cs24001']);
});

test('student can read the exam list', async () => {
  assert.equal((await call('GET', '/api/exam-schedules', { token: s.student })).status, 200);
});

test('register numbers of any format are accepted', async () => {
  const regNos = ['2024/CSE-07', '1RV24CS001', '240101', 'BT-24.EC.9'];
  const r = await call('POST', '/api/students/bulk', {
    token: s.admin,
    body: regNos.map((regNo) => ({ name: 'Any', regNo, department: 'EE', semester: '1' })),
  });
  assert.equal(r.data.summary.validRecords, regNos.length, JSON.stringify(r.data));
  const stored = (await call('GET', '/api/students', { token: s.admin })).data.map((x) => x.regNo);
  for (const regNo of regNos) assert.ok(stored.includes(regNo.toLowerCase()), regNo);
});

test('student is blocked from admin actions', async () => {
  const t = s.student;
  for (const [m, p, body] of [
    ['GET', '/api/students/stats'],
    ['POST', '/api/rooms', { room_no: 'X' }],
    ['POST', '/api/allocate-seats', { examId: s.examId, roomType: 'classroom' }],
    ['DELETE', `/api/allocations/exam/${s.examId}`],
    ['POST', '/api/auth/add', { role: 'admin', userId: 'evil', name: 'e', password: 'e' }],
    ['GET', '/api/attendance/invigilator/FAC001'],
    ['POST', '/api/send-mails/counts', {}],
    ['POST', '/api/exam-schedules/bulk', []],
  ]) {
    assert.equal((await call(m, p, { token: t, body })).status, 403, `${m} ${p}`);
  }
});

// ---------- invigilator ----------

test('invigilator can read only their own duties', async () => {
  const fac = await login('invigilator', 'FAC001', 'own-password');
  assert.ok(fac);
  assert.ok(![401, 403].includes((await call('GET', '/api/attendance/invigilator/FAC001', { token: fac })).status));
  assert.equal((await call('GET', '/api/attendance/invigilator/FAC002', { token: fac })).status, 403);
  assert.equal((await call('POST', '/api/attendance/mark-attendance', { token: fac, body: { facultyId: 'FAC002' } })).status, 403);
  assert.equal((await call('GET', '/api/faculty-allocations/staff', { token: fac })).status, 403);
  assert.equal((await call('POST', '/api/faculty-allocations', { token: fac, body: {} })).status, 403);
});

test('admin can read any duties and mail counts', async () => {
  assert.ok(![401, 403].includes((await call('GET', '/api/attendance/invigilator/FAC002', { token: s.admin })).status));
  assert.equal((await call('POST', '/api/send-mails/counts', { token: s.admin, body: { examDate: DATE, examTime: 'FN' } })).status, 200);
});

// ---------- misc ----------

test('warm-up is public and shows no data; totals are for the admin', async () => {
  const warm = await call('GET', '/api/warm');
  assert.equal(warm.status, 200);
  assert.deepEqual(warm.data, { status: 'OK' });

  assert.equal((await call('GET', '/api/stats')).status, 401);
  assert.equal((await call('GET', '/api/stats', { token: s.student })).status, 403);
  const count = async (path) => (await call('GET', path, { token: s.admin })).data.length;
  assert.deepEqual((await call('GET', '/api/stats', { token: s.admin })).data, {
    rooms: await count('/api/rooms'), exams: await count('/api/exam-schedules'), students: await count('/api/students'),
  });
});

test('no debug details are sent', async () => {
  assert.equal((await call('GET', '/api/attendance/debug/FAC001', { token: s.admin })).status, 404);
  const noDuty = await call('GET', '/api/attendance/invigilator/FAC002', { token: s.admin });
  assert.equal(noDuty.status, 200);
  assert.equal(noDuty.data.noDuty, true);
  assert.ok(!('debug' in noDuty.data));
});

test('mistakes are explained, and database details are not', async () => {
  const room = { room_no: 'B1', floor_no: 1, block: 'B', capacity: 10, room_type: 'garage' };
  const badType = await call('POST', '/api/rooms/bulk', { token: s.admin, body: [room] });
  assert.equal(badType.status, 400);
  assert.match(badType.data.message, /room_type must be classroom, lab or drawing hall/);

  const missing = await call('POST', '/api/rooms', { token: s.admin, body: { room_no: 'B2' } });
  assert.equal(missing.status, 400);

  const badId = await call('GET', '/api/rooms/not-an-id', { token: s.admin });
  assert.equal(badId.status, 400);
  assert.deepEqual(badId.data, { message: 'Invalid _id' });

  // Not a list: the server code fails, and the answer must not show how.
  const crash = await call('POST', '/api/rooms/bulk', { token: s.admin, body: { rooms: 1 } });
  assert.equal(crash.status, 500);
  assert.deepEqual(crash.data, { message: 'Something went wrong. Please try again.' });
});

test('the indexes for the live board exist', async () => {
  const keys = async (name) => (await srv.db.collection(name).indexes()).map((i) => Object.keys(i.key).join());
  assert.ok((await keys('attendances')).includes('exam,room'));
  assert.ok((await keys('facultyallocations')).includes('exam'));
});

test('change-password checks the current password', async () => {
  const r = await call('POST', '/api/auth/change-password', {
    body: { role: 'student', userId: 'CS24001', currentPassword: 'bad', newPassword: 'n' },
  });
  assert.equal(r.status, 401);
});

test('login tokens are never written to the server log', () => {
  assert.ok(!srv.log.includes(s.admin));
});
