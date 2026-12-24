// New users must choose their own password before they can do anything else.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';

const FIRST = 'given-by-admin';
let srv;
let admin;
const call = (...a) => srv.call(...a);
const add = (body) => call('POST', '/api/auth/add', { token: admin, body: { role: 'student', name: 'New', password: FIRST, ...body } });
const signIn = (userId, password, role = 'student') => call('POST', '/api/auth/login', { body: { role, userId, password } });
const change = (userId, newPassword, currentPassword = FIRST, role = 'student') =>
  call('POST', '/api/auth/change-password', { body: { role, userId, currentPassword, newPassword } });

before(async () => {
  srv = await startServer({ DEMO_REFRESH_KEY: 'key' });
  admin = await srv.login('admin', 'admin', 'admin');
  assert.equal((await add({ userId: 'S1' })).status, 200);
  assert.equal((await add({ userId: 'headadmin', role: 'admin' })).status, 200);
});
after(async () => { await srv?.stop(); });

test('the first login works but opens nothing until the password is changed', async () => {
  const r = await signIn('S1', FIRST);
  assert.equal(r.status, 200);
  assert.equal(r.data.user.mustChangePassword, true);
  for (const path of ['/api/rooms', '/api/my-exams', '/api/hall-ticket', '/api/registrations', '/api/allocations']) {
    const blocked = await call('GET', path, { token: r.data.token });
    assert.equal(blocked.status, 403, path);
    assert.equal(blocked.data.mustChangePassword, true, path);
  }
});

test('a new admin is blocked in the same way', async () => {
  const { token } = (await signIn('headadmin', FIRST, 'admin')).data;
  assert.equal((await call('GET', '/api/students', { token })).status, 403);
  assert.equal((await call('POST', '/api/auth/add', { token, body: { role: 'admin', userId: 'x', name: 'x', password: 'long-enough' } })).status, 403);
});

test('weak new passwords are refused', async () => {
  for (const password of ['short', '1234567', 'pass123', 'PASS123', 'admin', 'headadmin', 'HeadAdmin', FIRST]) {
    const r = await change('headadmin', password, FIRST, 'admin');
    assert.equal(r.status, 400, password);
    assert.ok(r.data.msg, password);
  }
  assert.equal((await signIn('headadmin', FIRST, 'admin')).data.user.mustChangePassword, true, 'nothing was changed');
});

test('after choosing a password the user works normally', async () => {
  const old = (await signIn('S1', FIRST)).data.token;
  assert.equal((await change('S1', 'my-own-password')).status, 200);
  assert.equal((await signIn('S1', FIRST)).status, 401);
  const r = await signIn('S1', 'my-own-password');
  assert.equal(r.data.user.mustChangePassword, false);
  assert.equal((await call('GET', '/api/rooms', { token: r.data.token })).status, 200);
  assert.equal((await call('GET', '/api/rooms', { token: old })).status, 403, 'the first token stays blocked');
});

test('an admin cannot give out a weak first password', async () => {
  for (const password of ['pass123', 'short', 'longuserid', undefined, 12345678]) {
    assert.equal((await add({ userId: 'longuserid', password })).status, 400, String(password));
  }
  const { data } = await call('POST', '/api/auth/add-multiple', {
    token: admin,
    body: { users: [
      { role: 'student', userId: 'B1', name: 'B1', password: 'pass123' },
      { role: 'student', userId: 'B2', name: 'B2', password: FIRST },
    ] },
  });
  assert.deepEqual(data.results.map((r) => r.status), ['Failed', 'Success']);
  assert.match(data.results[0].msg, /at least 8/);
  assert.equal((await signIn('B2', FIRST)).data.user.mustChangePassword, true);
});

test('accounts from before this rule are not locked out', async () => {
  assert.equal((await signIn('admin', 'admin', 'admin')).data.user.mustChangePassword, false);
});

test('demo logins still open straight away', async () => {
  const refresh = await call('POST', '/api/demo/refresh', { headers: { 'X-Demo-Key': 'key' } });
  assert.equal(refresh.status, 200);
  for (const [role, userId] of [['admin', 'demo-admin'], ['invigilator', 'FAC001'], ['student', 'CS24001']]) {
    const r = await signIn(userId, 'pass123', role);
    assert.equal(r.data.user?.mustChangePassword, false, userId);
    assert.equal((await call('GET', '/api/rooms', { token: r.data.token })).status, 200, userId);
  }
});
