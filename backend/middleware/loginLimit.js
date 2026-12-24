import { createHash } from 'node:crypto';
import LoginAttempt from '../models/LoginAttempt.js';

const MAX_ATTEMPTS = 10;
const WINDOW_MS = 15 * 60 * 1000;

async function countAttempt(_id, expiresAt) {
  const add = () =>
    LoginAttempt.findOneAndUpdate(
      { _id },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
      { upsert: true, returnDocument: 'after' },
    ).lean();
  try {
    return (await add()).count;
  } catch (error) {
    // Two first attempts at the same moment: one creates the record, the other retries.
    if (error.code === 11000) return (await add()).count;
    throw error;
  }
}

// Allows 10 password checks per login and network in each 15-minute window.
// The network is part of the key so that nobody can lock another person out by
// typing wrong passwords for them from elsewhere. Each attempt is counted before
// the password is checked, so guesses sent at the same time can't slip through.
export const loginLimit = async (req, res, next) => {
  try {
    const { role, userId } = req.body ?? {};
    const window = Math.floor(Date.now() / WINDOW_MS);
    const windowEnd = (window + 1) * WINDOW_MS;
    const key = createHash('sha256').update(JSON.stringify([role, userId, req.ip, window])).digest('hex');

    if ((await countAttempt(key, new Date(windowEnd))) > MAX_ATTEMPTS) {
      const seconds = Math.ceil((windowEnd - Date.now()) / 1000);
      res.set('Retry-After', String(seconds));
      return res.status(429).json({
        success: false,
        msg: `Too many attempts. Try again in ${Math.ceil(seconds / 60)} minute(s).`,
      });
    }

    // The controller calls this once the password turns out to be right.
    req.clearAttempts = () => LoginAttempt.deleteOne({ _id: key });
    next();
  } catch (error) {
    next(error);
  }
};
