// A student nobody has marked yet must not be counted as present.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';
import { todayIn } from '../utils/dates.js';

const DATE = todayIn(); // invigilators can mark attendance only during the session
let srv;
const s = {};
const call = (...a) => srv.call(...a);
const post = async (path, body, token = s.admin) => {
  const r = await call('POST', path, { token, body });
  assert.ok(r.status < 300, `${path} ${r.status} ${JSON.stringify(r.data)}`);
  return r.data;
};
const hall = async (facultyId, token) =>
  (await call('GET', `/api/attendance/invigilator/${facultyId}?date=${DATE}&time=FN`, { token })).data;
const statusOf = (data, regNo) => data.students.find((x) => x.student.regNo === regNo).attendance.status;
const counts = ({ summary }) => [summary.presentCount, summary.absentCount, summary.notMarkedCount];

before(async () => {
  srv = await startServer({}, { clock: '10:00' });
  s.admin = await srv.login('admin', 'admin', 'admin');
  await post('/api/rooms/bulk', [{ room_no: 'R1', floor_no: 1, block: 'BG', capacity: 10, room_type: 'classroom' }]);
  const exam = (await post('/api/exam-schedules', {
    date: DATE, time: 'FN', subject: 'OS', subjectCode: 'CS301', department: 'CSE', semester: '5', type: 'regular',
  }))._id;
  await post('/api/students/bulk', ['S1', 'S2', 'S3'].map((regNo) => ({
    name: regNo, regNo, department: 'CSE', semester: '5', email: '', examDate: DATE, subject: 'OS', subjectCode: 'CS301',
  })));
  await post('/api/allocate-seats', { examId: exam, roomType: 'classroom' });
  const room = (await call('GET', `/api/allocations?examId=${exam}`, { token: s.admin })).data[0].room._id;
  for (const facultyId of ['FAC001', 'FAC002']) {
    await srv.addUser('invigilator', facultyId, facultyId, 'pw');
    await srv.db.collection('facultyallocations').insertOne({
      facultyId, facultyName: facultyId, designation: 'faculty', role: 'invigilator', email: 'f@example.com',
      exam: new srv.db.base.Types.ObjectId(exam), room: new srv.db.base.Types.ObjectId(room),
    });
    s[facultyId] = await srv.login('invigilator', facultyId, 'pw');
  }
  s.send = (path, student, extra) => post(path, {
    studentId: student._id, examId: exam, roomId: room, facultyId: 'FAC001', facultyName: 'FAC001', ...extra,
  }, s.FAC001);
});
after(async () => { await srv?.stop(); });

test('students are "not marked" until someone marks them', async () => {
  const data = await hall('FAC001', s.FAC001);
  assert.deepEqual(data.students.map((x) => x.attendance.status), ['not_marked', 'not_marked', 'not_marked']);
  assert.deepEqual(counts(data), [0, 0, 3]);
});

test('marking one present and one absent leaves the third not marked', async () => {
  const [a, b] = (await hall('FAC001', s.FAC001)).students;
  await s.send('/api/attendance/mark-attendance', a.student, { status: 'present' });
  await s.send('/api/attendance/mark-attendance', b.student, { status: 'absent' });
  assert.deepEqual(counts(await hall('FAC001', s.FAC001)), [1, 1, 1]);
});

test('a second invigilator in the same room sees the same marks', async () => {
  const mine = await hall('FAC001', s.FAC001);
  const theirs = await hall('FAC002', s.FAC002);
  assert.deepEqual(theirs.students.map((x) => x.attendance.status), mine.students.map((x) => x.attendance.status));
  assert.deepEqual(counts(theirs), [1, 1, 1]);
});

test('"not marked" is never saved as an attendance status', async () => {
  const last = (await hall('FAC001', s.FAC001)).students[2];
  const r = await call('POST', '/api/attendance/mark-attendance', {
    token: s.FAC001,
    body: { studentId: last.student._id, examId: last.exam._id, roomId: last.student._id, status: 'not_marked', facultyId: 'FAC001', facultyName: 'FAC001' },
  });
  assert.ok(r.status >= 400);
  assert.equal(statusOf(await hall('FAC001', s.FAC001), last.student.regNo), 'not_marked');
});

test('a student reported for malpractice was there, so they count as present', async () => {
  const last = (await hall('FAC001', s.FAC001)).students[2];
  await s.send('/api/attendance/report-malpractice', last.student, { description: 'Phone found' });
  assert.deepEqual(counts(await hall('FAC001', s.FAC001)), [2, 1, 0]);
});
