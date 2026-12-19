// Starts the real backend against a throwaway in-memory MongoDB for tests.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MongoMemoryServer } from 'mongodb-memory-server';

const BACKEND_DIR = fileURLToPath(new URL('..', import.meta.url));

export async function startServer(extraEnv = {}) {
  const port = 5100 + Math.floor(Math.random() * 800);
  const base = `http://localhost:${port}`;
  const mongo = await MongoMemoryServer.create();
  const server = spawn(process.execPath, ['server.js'], {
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
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const ctx = { log: '', base };
  server.stdout.on('data', (d) => (ctx.log += d));
  server.stderr.on('data', (d) => (ctx.log += d));

  ctx.call = async (method, path, { token, body } = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body && method !== 'GET' ? JSON.stringify(body) : undefined,
    });
    let data = null;
    try { data = await res.json(); } catch { /* not JSON */ }
    return { status: res.status, data };
  };
  ctx.login = async (role, userId, password) =>
    (await ctx.call('POST', '/api/auth/login', { body: { role, userId, password } })).data?.token;
  ctx.stop = async () => {
    server.kill();
    await mongo.stop();
  };

  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(base + '/api/health')).ok) {
        await fetch(base + '/api/auth/init-admin');
        return ctx;
      }
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  await ctx.stop();
  throw new Error('Server did not start:\n' + ctx.log);
}
