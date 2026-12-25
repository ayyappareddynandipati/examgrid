// Daily demo refresh: POST /api/demo/refresh rebuilds the demo exams around today.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { refreshDemoData } from '../utils/demoData.js';
import { startServer } from './helpers.js';
import { todayIn } from '../utils/dates.js';

const KEY = 'test-demo-key';
let s;
let off;

before(async () => {
  [s, off] = await Promise.all([
    startServer({ DEMO_REFRESH_KEY: KEY }),
    startServer({ DEMO_REFRESH_KEY: '' }),
  ]);
  s.admin = await s.login('admin', 'admin', 'admin');
  await mongoose.connect(s.mongoUri);
});
after(async () => {
  await mongoose.disconnect();
  await Promise.all([s?.stop(), off?.stop()]);
});

const refresh = (key) => fetch(`${s.base}/api/demo/refresh`, { method: 'POST', headers: key ? { 'X-Demo-Key': key } : {} })
  .then(async (r) => ({ status: r.status, data: await r.json() }));

const TODAY = todayIn('Asia/Kolkata');
const addDays = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

test('refresh is turned off when no key is set', async () => {
  const r = await fetch(`${off.base}/api/demo/refresh`, { method: 'POST', headers: { 'X-Demo-Key': 'anything' } });
  assert.equal(r.status, 404);
});

test('refresh needs the right key', async () => {
  assert.equal((await refresh()).status, 401);
  assert.equal((await refresh('wrong')).status, 401);
});

test('refresh builds the demo around today', async () => {
  // An exam that is not part of the demo must survive the refresh.
  const other = await s.call('POST', '/api/exam-schedules', {
    token: s.admin,
    body: { date: '2027-03-01', time: 'FN', subject: 'Thermodynamics', subjectCode: 'ME201', department: 'MECH', semester: '3', type: 'regular' },
  });
  assert.ok([200, 201].includes(other.status), JSON.stringify(other.data));

  const r = await refresh(KEY);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.today, TODAY);
  assert.equal(r.data.exams, 6);
  assert.equal(r.data.seats, r.data.students);

  const exams = (await s.call('GET', '/api/exam-schedules', { token: s.admin })).data;
  const list = Array.isArray(exams) ? exams : exams.data;
  const byCode = Object.fromEntries(list.map((e) => [e.subjectCode, e]));
  assert.ok(byCode.ME201, 'other exam kept');
  assert.equal(byCode.CS304.date.slice(0, 10), addDays(-1));
  assert.equal(byCode.CS301.date.slice(0, 10), TODAY);
  assert.equal(byCode.CS302.date.slice(0, 10), TODAY);
  assert.equal(byCode.CS303.date.slice(0, 10), addDays(1));
  assert.equal(byCode.EC302.date.slice(0, 10), addDays(2));
  const today = list.filter((e) => e.date.slice(0, 10) === TODAY).map((e) => e.time);
  assert.deepEqual(today, ['FN', 'FN', 'AN'], 'forenoon comes before afternoon');
});

test('today forenoon is a mixed session with no same-paper neighbours', async () => {
  const board = (await s.call('GET', `/api/exam-day/board?date=${TODAY}&time=FN`, { token: s.admin })).data;
  assert.equal(board.summary.students, 34);
  assert.equal(board.summary.rooms, 2);
  for (const room of board.rooms) assert.equal(room.invigilators.length, 1);
  // Mixed seating: both papers share each room.
  for (const room of board.rooms) assert.deepEqual(room.exams.map((e) => e.subjectCode).sort(), ['CS301', 'EC301']);

  const seats = (await s.call('GET', '/api/allocations', { token: s.admin })).data
    .filter((a) => ['CS301', 'EC301'].includes(a.exam?.subjectCode));
  const paper = new Map(seats.map((a) => [`${a.room._id ?? a.room}:${a.seatNumber}`, a.exam.subjectCode]));
  for (const [key, code] of paper) {
    const [room, seat] = key.split(':');
    const row = seat.charCodeAt(0);
    const col = Number(seat.slice(1));
    const left = paper.get(`${room}:${seat[0]}${col - 1}`);
    const front = paper.get(`${room}:${String.fromCharCode(row - 1)}${col}`);
    assert.notEqual(left, code, `${seat} has the same paper on the left`);
    assert.notEqual(front, code, `${seat} has the same paper in front`);
  }
});

test('demo logins see today\'s exam', async () => {
  const student = await s.login('student', 'CS24001', 'pass123');
  assert.ok(student);
  const mine = (await s.call('GET', '/api/allocations', { token: student })).data;
  // One student, two exams: today and tomorrow.
  assert.deepEqual(mine.map((a) => [a.exam.subjectCode, a.exam.date.slice(0, 10)]).sort(), [['CS301', TODAY], ['CS303', addDays(1)]]);

  const fac = await s.login('invigilator', 'FAC001', 'pass123');
  const duty = await s.call('GET', `/api/attendance/invigilator/FAC001?date=${TODAY}&time=FN`, { token: fac });
  assert.equal(duty.status, 200, JSON.stringify(duty.data));
  assert.ok(duty.data.summary.totalStudents > 0);
});

test('only sessions that have started get attendance and malpractice marks', async () => {
  const board = async (day, time) => (await s.call('GET', `/api/exam-day/board?date=${day}&time=${time}`, { token: s.admin })).data.summary;
  for (const [clock, started] of [['00:10', []], ['08:59', []], ['09:00', ['FN']], ['13:59', ['FN']], ['14:00', ['FN', 'AN']]]) {
    await refreshDemoData(TODAY, new Date(`${TODAY}T${clock}:00+05:30`));
    for (const time of ['FN', 'AN']) {
      const summary = await board(TODAY, time);
      if (started.includes(time)) {
        assert.ok(summary.absent > 0, `${clock} ${time} absent`);
        assert.ok(summary.malpractice > 0, `${clock} ${time} malpractice`);
        // The demo student is left unmarked, so their hall ticket can still be scanned.
        assert.equal(summary.students - summary.marked, 1, `${clock} ${time} not marked`);
      } else {
        assert.deepEqual([summary.marked, summary.absent, summary.malpractice], [0, 0, 0], `${clock} ${time}`);
      }
      const counts = await s.call('POST', '/api/send-mails/counts', { token: s.admin, body: { examDate: TODAY, examTime: time } });
      assert.equal(counts.data.absentees, summary.absent);
    }
    assert.equal((await board(addDays(1), 'FN')).marked, 0, `${clock} tomorrow`);
    const finished = await board(addDays(-1), 'AN');
    assert.deepEqual([finished.marked, finished.absent, finished.malpractice], [17, 1, 1], `${clock} yesterday`);
  }
});

test('running it again replaces the demo instead of adding to it', async () => {

  const before = (await s.call('GET', '/api/allocations', { token: s.admin })).data.length;
  const r = await refresh(KEY);
  assert.equal(r.status, 200);
  assert.equal(r.data.removedOldExams, 6);
  assert.equal((await s.call('GET', '/api/allocations', { token: s.admin })).data.length, before);

  const board = (await s.call('GET', `/api/exam-day/board?date=${TODAY}&time=FN`, { token: s.admin })).data;
  assert.equal(board.summary.openAlerts, 0);
});

test('demo logins cannot change their password', async () => {
  for (const [role, userId] of [['student', 'CS24001'], ['invigilator', 'FAC001'], ['admin', 'demo-admin']]) {
    const r = await s.call('POST', '/api/auth/change-password', {
      body: { role, userId, currentPassword: 'pass123', newPassword: 'hijacked1' },
    });
    assert.equal(r.status, 403, `${userId}: ${JSON.stringify(r.data)}`);
    assert.ok(await s.login(role, userId, 'pass123'));
  }
});

test('demo admin can view everything', async () => {
  const res = await s.call('POST', '/api/auth/login', { body: { role: 'admin', userId: 'demo-admin', password: 'pass123' } });
  assert.equal(res.status, 200);
  assert.equal(res.data.user.readOnly, true);
  const t = res.data.token;
  for (const path of ['/api/rooms', '/api/exam-schedules', '/api/students', '/api/allocations', '/api/faculty-allocations',
    `/api/exam-day/board?date=${TODAY}&time=FN`, '/api/auth/export-users']) {
    assert.equal((await s.call('GET', path, { token: t })).status, 200, path);
  }
  const counts = await s.call('POST', '/api/send-mails/counts', { token: t, body: { examDate: TODAY, examTime: 'FN' } });
  assert.equal(counts.status, 200, JSON.stringify(counts.data));
});

test('demo admin gets a staff list with faculty and lab staff, so Smart Allocate can be tried', async () => {
  const t = await s.login('admin', 'demo-admin', 'pass123');
  const { status, data } = await s.call('GET', '/api/faculty-allocations/staff', { token: t });
  assert.equal(status, 200);
  assert.deepEqual(data.map((p) => [p.facultyId, p.designation]), [
    ['FAC001', 'faculty'], ['FAC002', 'faculty'], ['FAC003', 'faculty'], ['LAB001', 'lab technician'],
  ]);
});

test('an older login without a designation: LAB001 still counts as a lab technician', async () => {
  const logins = s.db.collection('invigilators');
  await logins.updateMany({}, { $unset: { designation: '' } });
  const { data } = await s.call('GET', '/api/faculty-allocations/staff', { token: s.admin });
  assert.deepEqual(data.map((p) => p.designation), ['faculty', 'faculty', 'faculty', 'lab technician']);
  await refreshDemoData(TODAY);
  assert.equal((await logins.findOne({ userId: 'LAB001' })).designation, 'lab technician');
});

test('the demo sees only demo accounts, never the real admin', async () => {
  await s.addUser('student', 'REAL01', 'Real Student', 'secret-pass-1');
  const demo = await s.login('admin', 'demo-admin', 'pass123');
  const ids = async (token, query = '') =>
    (await s.call('GET', `/api/auth/export-users${query}`, { token })).data.users.map((u) => u.userId).sort();
  assert.deepEqual(await ids(demo), ['CS24001', 'CS24010', 'FAC001', 'FAC002', 'FAC003', 'LAB001', 'demo-admin']);
  assert.deepEqual(await ids(demo, '?role=admin'), ['demo-admin']);
  assert.deepEqual(await ids(demo, '?role=student'), ['CS24001', 'CS24010']);
  const all = await ids(s.admin);
  assert.ok(all.includes('admin') && all.includes('REAL01'), 'the real admin still sees everyone');
});

test('demo admin cannot change anything', async () => {
  const t = await s.login('admin', 'demo-admin', 'pass123');
  const rooms = (await s.call('GET', '/api/rooms', { token: t })).data;
  const room = rooms[0]._id;
  const exam = (await s.call('GET', '/api/exam-schedules', { token: t })).data;
  const examId = (Array.isArray(exam) ? exam : exam.data)[0]._id;
  const writes = [
    ['POST', '/api/rooms', { room_no: 'X1', floor_no: 1, block: 'X', capacity: 10, room_type: 'classroom' }],
    ['PUT', `/api/rooms/${room}`, { capacity: 1 }],
    ['DELETE', `/api/rooms/${room}`],
    ['DELETE', `/api/allocations/exam/${examId}`],
    ['POST', '/api/allocate-seats', { examId, roomType: 'classroom' }],
    ['POST', '/api/faculty-allocations/replace', {}],
    ['POST', '/api/auth/add', { userId: 'x', name: 'x', password: 'x', role: 'admin' }],
    ['POST', '/api/attendance/mark-attendance', {}],
    ['POST', '/api/exam-day/swap', {}],
  ];
  for (const [method, path, body] of writes) {
    const r = await s.call(method, path, { token: t, body });
    assert.equal(r.status, 403, `${method} ${path}: ${JSON.stringify(r.data)}`);
    assert.equal(r.data.readOnly, true);
  }
  assert.equal((await s.call('GET', '/api/rooms', { token: t })).data.length, rooms.length);
});

test('user export never includes password hashes', async () => {
  const { users } = (await s.call('GET', '/api/auth/export-users', { token: s.admin })).data;
  assert.ok(users.length > 0);
  assert.ok(users.every((u) => !('password' in u)));
});

test('the real admin keeps full access', async () => {
  const r = await s.call('POST', '/api/rooms', {
    token: s.admin, body: { room_no: 'Z9', floor_no: 1, block: 'Z', capacity: 10, room_type: 'classroom' },
  });
  assert.ok([200, 201].includes(r.status), JSON.stringify(r.data));
});

test('demo invigilator and student can view but not change anything', async () => {
  const fac = await s.login('invigilator', 'FAC001', 'pass123');
  const duty = await s.call('GET', `/api/attendance/invigilator/FAC001?date=${TODAY}&time=FN`, { token: fac });
  assert.equal(duty.status, 200);
  assert.equal((await s.call('GET', `/api/attendance/report/FAC001?date=${TODAY}&time=FN`, { token: fac })).status, 200);
  assert.equal((await s.call('GET', `/api/exam-day/alerts/mine?date=${TODAY}&time=FN`, { token: fac })).status, 200);
  const student = duty.data.students[0];
  const before = (await s.call('GET', `/api/exam-day/board?date=${TODAY}&time=FN`, { token: s.admin })).data.summary;
  for (const [method, path, body] of [
    ['POST', '/api/exam-day/alerts', { date: TODAY, time: 'FN', type: 'answer_sheets' }],
    ['POST', '/api/attendance/mark-attendance', { facultyId: 'FAC001', studentId: student?._id ?? student?.student?._id, status: 'absent' }],
    ['POST', '/api/attendance/report-malpractice', { facultyId: 'FAC001' }],
  ]) {
    const r = await s.call(method, path, { token: fac, body });
    assert.equal(r.status, 403, `${path}: ${JSON.stringify(r.data)}`);
    assert.equal(r.data.readOnly, true);
  }
  const board = (await s.call('GET', `/api/exam-day/board?date=${TODAY}&time=FN`, { token: s.admin })).data;
  assert.deepEqual(board.summary, before);

  const stu = await s.login('student', 'CS24001', 'pass123');
  assert.equal((await s.call('GET', '/api/allocations', { token: stu })).status, 200);
  const w = await s.call('POST', '/api/students/bulk', { token: stu, body: { students: [] } });
  assert.equal(w.status, 403);
  assert.equal(w.data.readOnly, true);
});

test('the demo invigilator has a room in both sessions today', async () => {
  const fac = await s.login('invigilator', 'FAC001', 'pass123');
  for (const time of ['FN', 'AN']) {
    const r = await s.call('GET', `/api/attendance/invigilator/FAC001?date=${TODAY}&time=${time}`, { token: fac });
    assert.equal(r.status, 200, time);
    assert.ok(r.data.students.length > 0, time);
  }
});

test('the demo invigilator can scan the demo student\'s hall ticket', async () => {
  const student = await s.login('student', 'CS24001', 'pass123');
  const { code } = (await s.call('GET', '/api/hall-ticket', { token: student })).data.exams[0];
  const fac = await s.login('invigilator', 'FAC001', 'pass123');
  const r = await s.call('POST', '/api/attendance/scan', { token: fac, body: { code, date: TODAY, time: 'FN' } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.student.regNo, 'cs24001');
});

// Every route that can change data, for every demo login: all must be refused
// by the read-only check before they reach the route.
const WRITE_ROUTES = [
  ['POST', '/api/auth/add'], ['POST', '/api/auth/add-multiple'],
  ['POST', '/api/rooms'], ['PUT', '/api/rooms/x'], ['DELETE', '/api/rooms/x'], ['POST', '/api/rooms/bulk'],
  ['POST', '/api/exam-schedules'], ['PUT', '/api/exam-schedules/x'], ['DELETE', '/api/exam-schedules/x'], ['POST', '/api/exam-schedules/bulk'],
  ['POST', '/api/students'], ['PUT', '/api/students/x'], ['DELETE', '/api/students/x'], ['POST', '/api/students/bulk'],
  ['DELETE', '/api/registrations/x'],
  ['POST', '/api/faculty-allocations'], ['PUT', '/api/faculty-allocations/x'], ['DELETE', '/api/faculty-allocations/x'],
  ['POST', '/api/faculty-allocations/replace'], ['POST', '/api/faculty-allocations/notify'],
  ['POST', '/api/attendance/mark-attendance'], ['POST', '/api/attendance/report-malpractice'],
  ['POST', '/api/send-mails'], ['POST', '/api/send-mails/absentees'], ['POST', '/api/send-mails/malpractice'],
  ['POST', '/api/exam-day/swap'], ['POST', '/api/exam-day/alerts'], ['PATCH', '/api/exam-day/alerts/x'],
  ['POST', '/api/allocate-seats'], ['POST', '/api/allocate-session'], ['DELETE', '/api/allocations/x'],
  ['DELETE', '/api/allocations/exam/x'], ['POST', '/api/notify-students'],
];

test('every demo login is refused on every route that changes data', async () => {
  const logins = [['admin', 'demo-admin'], ['invigilator', 'FAC001'], ['student', 'CS24001']];
  const before = (await s.call('GET', `/api/exam-day/board?date=${TODAY}&time=FN`, { token: s.admin })).data.summary;
  for (const [role, userId] of logins) {
    const token = await s.login(role, userId, 'pass123');
    for (const [method, path] of WRITE_ROUTES) {
      const r = await s.call(method, path, { token, body: { date: TODAY, time: 'FN' } });
      assert.equal(r.status, 403, `${userId} ${method} ${path} -> ${r.status}`);
      assert.equal(r.data.readOnly, true, `${userId} ${method} ${path}`);
    }
    const pw = await s.call('POST', '/api/auth/change-password', { body: { role, userId, currentPassword: 'pass123', newPassword: 'hacked123' } });
    assert.equal(pw.status, 403, `${userId} change-password`);
  }
  const after = (await s.call('GET', `/api/exam-day/board?date=${TODAY}&time=FN`, { token: s.admin })).data.summary;
  assert.deepEqual(after, before);
});
