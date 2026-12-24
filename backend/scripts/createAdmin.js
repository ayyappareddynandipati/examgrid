// Creates an admin login. Set ADMIN_PASSWORD (and optionally ADMIN_ID, default
// "admin") in backend/.env or the environment, then run: npm run create-admin
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { Admin } from '../models/index.js';
import { passwordProblem } from '../utils/passwordRules.js';

dotenv.config({ quiet: true });

async function main() {
  const userId = process.env.ADMIN_ID || 'admin';
  const password = process.env.ADMIN_PASSWORD || '';
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set');
  const problem = passwordProblem(password, userId);
  if (problem) throw new Error(`ADMIN_PASSWORD: ${problem}`);

  await mongoose.connect(process.env.MONGODB_URI);
  if (await Admin.exists({ userId })) throw new Error(`Admin "${userId}" already exists; nothing was changed`);
  await Admin.create({ userId, name: 'Admin', password: await bcrypt.hash(password, 10), role: 'admin' });
  console.log(`Admin "${userId}" created`);
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
