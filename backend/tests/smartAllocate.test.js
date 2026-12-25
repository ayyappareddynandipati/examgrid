// POST /api/faculty-allocations/replace: new duties are saved completely or not
// at all. Runs on a replica set, which supports transactions like Atlas does.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';

const DATE = '2026-12-21';
let srv;
const s = {};
const call = (...a) => srv.call(...a);

const duty = (facultyId, room, exam = s.os) => ({ facultyId, facultyName: `Name ${facultyId}`, designation: 'faculty', role: 'invigilator', email: '', exam, room });
const replace = (duties, examIds = [s.os, s.db]) => call('POST', '/api/faculty-allocations/replace', { token: s.admin, body: { examIds, duties } });
const saved = async () => (await srv.db.collection('facultyallocations').find().toArray()).map((d) => `${d.facultyId} ${d.exam} ${d.room}`).sort();

before(async () => {
  srv = await startServer({}, { replicaSet: true });
  s.admin = await srv.login('admin', 'admin', 'admin');
  await call('POST', '/api/rooms/bulk', {
    token: s.admin,
    body: ['R1', 'R2'].map((room_no) => ({ room_no, floor_no: 1, block: 'BG', capacity: 20, room_type: 'classroom' })),
  });
  [s.r1, s.r2] = (await call('GET', '/api/rooms', { token: s.admin })).data.map((r) => r._id);
  const exam = async (subjectCode, time) => (await call('POST', '/api/exam-schedules', {
    token: s.admin,
    body: { date: DATE, time, subject: subjectCode, subjectCode, department: 'CSE', semester: '5', type: 'regular' },
  })).data._id;
  s.os = await exam('CS301', 'FN');
  s.db = await exam('CS302', 'FN');
  s.other = await exam('EC301', 'FN');
  s.afternoon = await exam('CS303', 'AN');
});

after(async () => { await srv?.stop(); });

test('duties are saved, also for staff without an email', async () => {
  const r = await replace([duty('FAC001', s.r1), duty('FAC002', s.r2, s.db)]);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.saved, 2);
  assert.equal((await saved()).length, 2);
});

test('running it again replaces the duties, with the same people', async () => {
  assert.equal((await replace([duty('FAC001', s.r2)])).status, 200);
  assert.deepEqual(await saved(), [`FAC001 ${s.os} ${s.r2}`]);
});

test('a refused or failed change keeps the earlier duties', async () => {
  const earlier = await saved();
  assert.equal(earlier.length, 1);

  for (const [name, duties, examIds, status] of [
    ['no duties', [], undefined, 400],
    ['no name', [duty('FAC002', s.r1), { ...duty('FAC003', s.r2), facultyName: ' ' }], undefined, 400],
    ['same person twice', [duty('FAC002', s.r1), duty('FAC002', s.r2, s.db)], undefined, 400],
    ['an exam that was not chosen', [duty('FAC002', s.r1, s.other)], undefined, 400],
    ['two sessions', [duty('FAC002', s.r1)], [s.os, s.afternoon], 400],
    ['unknown room', [duty('FAC002', s.os)], undefined, 404],
    ['unknown exam', [duty('FAC002', s.r1, s.r1)], [s.r1], 404],
  ]) {
    const r = await replace(duties, examIds);
    assert.equal(r.status, status, `${name}: ${JSON.stringify(r.data)}`);
    assert.deepEqual(await saved(), earlier, name);
  }

  // A database rule makes the second insert fail, after the old duties were removed.
  await srv.db.db.command({ collMod: 'facultyallocations', validator: { facultyId: { $ne: 'FAC009' } } });
  const failed = await replace([duty('FAC002', s.r1), duty('FAC009', s.r2)]);
  await srv.db.db.command({ collMod: 'facultyallocations', validator: {} });
  assert.equal(failed.status, 500);
  assert.deepEqual(await saved(), earlier);
});

test('someone on duty for another exam of the session is refused', async () => {
  assert.equal((await replace([duty('FAC005', s.r1, s.other)], [s.other])).status, 200);
  const earlier = await saved();
  const r = await replace([duty('FAC005', s.r2)]);
  assert.equal(r.status, 409);
  assert.match(r.data.message, /FAC005.*EC301/);
  assert.deepEqual(await saved(), earlier);
  // Another session is fine.
  assert.equal((await replace([duty('FAC005', s.r2, s.afternoon)], [s.afternoon])).status, 200);
});

test('the staff list comes from invigilator logins', async () => {
  await srv.addUser('invigilator', 'FAC005', 'Dr. Five', 'x');
  await srv.addUser('invigilator', 'LAB007', 'Mr. Seven', 'x');
  await srv.db.collection('facultyallocations').insertOne({
    facultyId: 'LAB007', facultyName: 'Mr. Seven', designation: 'Lab Technician', email: 'lab7@example.com', createdAt: new Date(),
  });
  const { data } = await call('GET', '/api/faculty-allocations/staff', { token: s.admin });
  assert.deepEqual(data, [
    { facultyId: 'FAC005', facultyName: 'Dr. Five', designation: 'faculty', email: '' },
    { facultyId: 'LAB007', facultyName: 'Mr. Seven', designation: 'lab technician', email: 'lab7@example.com' },
  ]);
});
