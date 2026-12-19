// Daily demo refresh: POST /api/demo/refresh rebuilds the demo exams around today.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';
import { todayIn } from '../utils/demoData.js';

const KEY = 'test-demo-key';
let s;
let off;

before(async () => {
  [s, off] = await Promise.all([
    startServer({ DEMO_REFRESH_KEY: KEY }),
    startServer({ DEMO_REFRESH_KEY: '' }),
  ]);
  s.admin = await s.login('admin', 'admin', 'admin');
});
after(async () => {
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
  assert.equal(r.data.exams, 5);
  assert.equal(r.data.seats, r.data.students);

  const exams = (await s.call('GET', '/api/exam-schedules', { token: s.admin })).data;
  const list = Array.isArray(exams) ? exams : exams.data;
  const byCode = Object.fromEntries(list.map((e) => [e.subjectCode, e]));
  assert.ok(byCode.ME201, 'other exam kept');
  assert.equal(byCode.CS301.date.slice(0, 10), TODAY);
  assert.equal(byCode.CS302.date.slice(0, 10), TODAY);
  assert.equal(byCode.CS303.date.slice(0, 10), addDays(1));
  assert.equal(byCode.EC302.date.slice(0, 10), addDays(2));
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
  const student = await s.login('student', '22A91A0501', 'pass123');
  assert.ok(student);
  const mine = (await s.call('GET', '/api/allocations', { token: student })).data;
  assert.equal(mine.length, 1);
  assert.equal(mine[0].exam.subjectCode, 'CS301');
  assert.equal(mine[0].exam.date.slice(0, 10), TODAY);

  const fac = await s.login('invigilator', 'FAC001', 'pass123');
  const duty = await s.call('GET', `/api/attendance/invigilator/FAC001?date=${TODAY}&time=FN`, { token: fac });
  assert.equal(duty.status, 200, JSON.stringify(duty.data));
  assert.ok(duty.data.summary.totalStudents > 0);
});

test('running it again replaces the demo instead of adding to it', async () => {
  const fac = await s.login('invigilator', 'FAC001', 'pass123');
  await s.call('POST', '/api/exam-day/alerts', { token: fac, body: { date: TODAY, time: 'FN', type: 'answer_sheets' } });

  const before = (await s.call('GET', '/api/allocations', { token: s.admin })).data.length;
  const r = await refresh(KEY);
  assert.equal(r.status, 200);
  assert.equal(r.data.removedOldExams, 5);
  assert.equal((await s.call('GET', '/api/allocations', { token: s.admin })).data.length, before);

  const board = (await s.call('GET', `/api/exam-day/board?date=${TODAY}&time=FN`, { token: s.admin })).data;
  assert.equal(board.summary.openAlerts, 0);
});

test('demo passwords are reset by the refresh', async () => {
  const changed = await s.call('POST', '/api/auth/change-password', {
    body: { role: 'student', userId: '22A91A0501', currentPassword: 'pass123', newPassword: 'hijacked1' },
  });
  assert.equal(changed.status, 200, JSON.stringify(changed.data));
  await refresh(KEY);
  assert.ok(await s.login('student', '22A91A0501', 'pass123'));
});
