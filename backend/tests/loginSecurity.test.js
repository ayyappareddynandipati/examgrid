// Password guessing is limited, errors don't reveal which IDs exist, and the
// first admin is created by a script rather than a public URL.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { runScript, startServer } from './helpers.js';

const MAX_ATTEMPTS = 10;
let srv;

const signIn = (userId, password, ip = '10.0.0.1') =>
  srv.call('POST', '/api/auth/login', { body: { role: 'student', userId, password }, headers: { 'X-Forwarded-For': ip } });
const changePassword = (userId, currentPassword, ip) =>
  srv.call('POST', '/api/auth/change-password', {
    body: { role: 'student', userId, currentPassword, newPassword: 'new-pass' }, headers: { 'X-Forwarded-For': ip },
  });

before(async () => {
  srv = await startServer();
  for (const userId of ['S1', 'S2', 'S3', 'S4', 'S5']) await srv.addUser('student', userId, userId, 'right');
});
after(async () => { await srv?.stop(); });

test('login gives the same answer for an unknown ID and a wrong password', async () => {
  const unknown = await signIn('NOBODY', 'x');
  const wrong = await signIn('S1', 'x');
  assert.equal(wrong.status, 401);
  assert.deepEqual(unknown, wrong);
});

test('change-password gives the same answer for an unknown ID and a wrong password', async () => {
  const unknown = await changePassword('NOBODY', 'x', '10.0.0.2');
  const wrong = await changePassword('S1', 'x', '10.0.0.2');
  assert.equal(wrong.status, 401);
  assert.deepEqual(unknown, wrong);
});

test('login refuses values that are not text', async () => {
  assert.equal((await signIn({ $ne: null }, 'right')).status, 400);
  assert.equal((await signIn('S1', undefined)).status, 400);
});

test('too many wrong passwords block even the right one', async () => {
  for (let i = 0; i < MAX_ATTEMPTS; i++) assert.equal((await signIn('S2', 'x')).status, 401);
  assert.equal((await signIn('S2', 'right')).status, 429);
});

test('a block does not affect other people or other networks', async () => {
  assert.equal((await signIn('S1', 'right')).status, 200);
  assert.equal((await signIn('S2', 'right', '10.0.0.9')).status, 200);
});

test('guesses sent at the same time are all counted', async () => {
  const all = await Promise.all(Array.from({ length: 25 }, () => signIn('S3', 'x')));
  assert.equal(all.filter((r) => r.status === 401).length, MAX_ATTEMPTS);
  assert.equal(all.filter((r) => r.status === 429).length, 25 - MAX_ATTEMPTS);
});

test('a successful login resets the count', async () => {
  for (let i = 0; i < MAX_ATTEMPTS - 1; i++) await signIn('S4', 'x');
  assert.equal((await signIn('S4', 'right')).status, 200);
  assert.equal((await signIn('S4', 'x')).status, 401);
  assert.equal((await signIn('S4', 'right')).status, 200);
});

test('change-password guesses are limited too', async () => {
  for (let i = 0; i < MAX_ATTEMPTS; i++) await changePassword('S5', 'x', '10.0.0.3');
  assert.equal((await changePassword('S5', 'right', '10.0.0.3')).status, 429);
});

test('there is no public URL that creates an admin', async () => {
  assert.equal((await srv.call('GET', '/api/auth/init-admin')).status, 404);
});

const createAdmin = (env) => runScript('scripts/createAdmin.js', { MONGODB_URI: srv.mongoUri, ...env });

test('the create-admin script creates an admin who can log in', async () => {
  const r = await createAdmin({ ADMIN_ID: 'head', ADMIN_PASSWORD: 'a-long-password' });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(await srv.login('admin', 'head', 'a-long-password'));
});

test('the create-admin script refuses a short password', async () => {
  const r = await createAdmin({ ADMIN_ID: 'weak', ADMIN_PASSWORD: 'admin' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /at least 8/);
  assert.equal(await srv.db.collection('admins').countDocuments({ userId: 'weak' }), 0);
});

test('the create-admin script never overwrites an existing admin', async () => {
  const r = await createAdmin({ ADMIN_ID: 'admin', ADMIN_PASSWORD: 'a-long-password' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /already exists/);
  assert.ok(await srv.login('admin', 'admin', 'admin'));
});
