// Seat changes must be all-or-nothing. Runs on a replica set, which supports
// transactions (as MongoDB Atlas does). A database rule makes a write fail
// half-way, and the earlier seating must survive.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';

const DATE = '2026-12-21';
let srv;
const s = {};
const call = (...a) => srv.call(...a);

const setRule = (collection, validator) => srv.db.db.command({ collMod: collection, validator });
const seats = async () =>
  (await srv.db.collection('seatallocations').find().sort({ _id: 1 }).toArray())
    .map((a) => `${a.exam} ${a.student} ${a.room} ${a.seatNumber}`);

before(async () => {
  srv = await startServer({}, { replicaSet: true });
  s.admin = await srv.login('admin', 'admin', 'admin');
  await call('POST', '/api/rooms/bulk', {
    token: s.admin,
    body: ['R1', 'R2'].map((room_no) => ({ room_no, floor_no: 1, block: 'BG', capacity: 20, room_type: 'classroom' })),
  });
  const exam = async (subjectCode) => (await call('POST', '/api/exam-schedules', {
    token: s.admin,
    body: { date: DATE, time: 'FN', subject: subjectCode, subjectCode, department: 'CSE', semester: '5', type: 'regular' },
  })).data;
  const ids = [await exam('CS301'), await exam('CS302')].map((e) => e?._id || e?.exam?._id);
  [s.os, s.db] = ids;
  await call('POST', '/api/students/bulk', {
    token: s.admin,
    body: ['CS301', 'CS302'].flatMap((code, c) => [1, 2, 3].map((n) => ({
      name: `S${c}${n}`, regNo: `CS24${c}0${n}`, department: 'CSE', semester: '5', examDate: DATE, subject: code, subjectCode: code,
    }))),
  });
});

after(async () => { await srv?.stop(); });

test('a failed re-allocation keeps the earlier seats', async () => {
  const body = { examId: s.os, roomType: 'classroom' };
  assert.equal((await call('POST', '/api/allocate-seats', { token: s.admin, body })).status, 201);
  const earlier = await seats();
  assert.equal(earlier.length, 3);

  await setRule('seatallocations', { seatNumber: { $ne: 'A2' } });
  const r = await call('POST', '/api/allocate-seats', { token: s.admin, body });
  await setRule('seatallocations', {});

  assert.equal(r.status, 500);
  assert.deepEqual(await seats(), earlier);
});

test('a failed mixed seating keeps the earlier seats', async () => {
  const body = { examIds: [s.os, s.db], roomType: 'classroom' };
  assert.equal((await call('POST', '/api/allocate-session', { token: s.admin, body })).status, 201);
  const earlier = await seats();
  assert.equal(earlier.length, 6);

  await setRule('seatallocations', { seatNumber: { $ne: 'A2' } });
  const r = await call('POST', '/api/allocate-session', { token: s.admin, body });
  await setRule('seatallocations', {});

  assert.equal(r.status, 500);
  assert.deepEqual(await seats(), earlier);
});

test('a failed room swap leaves everyone in the original room', async () => {
  const rooms = (await call('GET', '/api/rooms', { token: s.admin })).data;
  const earlier = await seats();
  const from = rooms.find((r) => earlier[0].includes(r._id));
  const to = rooms.find((r) => r._id !== from._id);
  const body = { date: DATE, time: 'FN', fromRoomId: from._id, toRoomId: to._id, reason: 'Water leak' };

  // The swap log is written last, after the seats have been moved.
  await setRule('roomswaps', { reason: { $ne: 'Water leak' } });
  const failed = await call('POST', '/api/exam-day/swap', { token: s.admin, body });
  await setRule('roomswaps', {});
  assert.equal(failed.status, 500);
  assert.deepEqual(await seats(), earlier);

  assert.equal((await call('POST', '/api/exam-day/swap', { token: s.admin, body })).status, 200);
  assert.ok((await seats()).every((x) => x.includes(to._id)));
});
