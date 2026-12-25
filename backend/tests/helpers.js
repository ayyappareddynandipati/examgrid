// Starts the real backend against a throwaway in-memory MongoDB for tests.
import { execFile, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { MongoMemoryReplSet, MongoMemoryServer } from 'mongodb-memory-server';
import { todayIn } from '../utils/dates.js';

const BACKEND_DIR = fileURLToPath(new URL('..', import.meta.url));
const FAKE_CLOCK = new URL('./fakeClock.js', import.meta.url).href;

/** Runs a backend script without blocking, so open connections to the server stay alive. */
export const runScript = (script, env) => new Promise((resolve) => {
  execFile(process.execPath, [script], { cwd: BACKEND_DIR, env: { ...process.env, ...env } },
    (error, stdout, stderr) => resolve({ status: error ? error.code : 0, stdout, stderr }));
});

/**
 * @param extraEnv  extra environment variables for the server
 * @param options.clock  India time of day on the server, like '10:00'; by default the real time
 * @param options.replicaSet  use a one-node replica set, which supports transactions like Atlas does
 */
export async function startServer(extraEnv = {}, { replicaSet = false, clock } = {}) {
  const port = 5100 + Math.floor(Math.random() * 800);
  const base = `http://localhost:${port}`;
  const mongo = replicaSet ? await MongoMemoryReplSet.create({ replSet: { count: 1 } }) : await MongoMemoryServer.create();
  const db = await mongoose.createConnection(mongo.getUri('examtest')).asPromise();
  const server = spawn(process.execPath, ['--import', FAKE_CLOCK, 'server.js'], {
    cwd: BACKEND_DIR,
    env: {
      ...process.env,
      MONGODB_URI: mongo.getUri('examtest'),
      JWT_SECRET: 'test-secret',
      PORT: String(port),
      EMAIL_USER: '',
      EMAIL_PASS: '',
      ...extraEnv,
    },
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });
  const ctx = { log: '', base, db, mongoUri: mongo.getUri('examtest') };
  server.stdout.on('data', (d) => (ctx.log += d));
  server.stderr.on('data', (d) => (ctx.log += d));

  ctx.call = async (method, path, { token, body, headers } = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
      body: body && method !== 'GET' ? JSON.stringify(body) : undefined,
    });
    let data = null;
    try { data = await res.json(); } catch { /* not JSON */ }
    return { status: res.status, data };
  };
  ctx.login = async (role, userId, password) =>
    (await ctx.call('POST', '/api/auth/login', { body: { role, userId, password } })).data?.token;
  /** A user who has already chosen their own password. The first-login rules have their own test file. */
  ctx.addUser = async (role, userId, name, password) => {
    const collection = { student: 'studentschemas', invigilator: 'invigilators', admin: 'admins' }[role];
    await db.collection(collection).insertOne({ userId, name, role, password: await bcrypt.hash(password, 10) });
  };
  /** Sets the server's clock to a time in India, today or on another day. */
  ctx.setClock = (time, day = todayIn('Asia/Kolkata')) => new Promise((resolve) => {
    server.once('message', resolve);
    server.send({ now: Date.parse(`${day}T${time}:00+05:30`) });
  });
  ctx.stop = async () => {
    server.kill();
    await db.close();
    await mongo.stop();
  };

  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(base + '/api/health')).ok) {
        await db.collection('admins').insertOne({
          userId: 'admin', name: 'Admin', role: 'admin', password: await bcrypt.hash('admin', 10),
        });
        if (clock) await ctx.setClock(clock);
        return ctx;
      }
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  await ctx.stop();
  throw new Error('Server did not start:\n' + ctx.log);
}
