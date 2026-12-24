// POST /api/demo/refresh: moves the demo exams to today and the next days.
// Called once a day by a scheduler (e.g. cron-job.org). Turned off unless
// DEMO_REFRESH_KEY is set; the caller sends that key in the X-Demo-Key header.
import express from 'express';
import crypto from 'node:crypto';
import { refreshDemoData } from '../utils/demoData.js';
import { todayIn } from '../utils/dates.js';

const router = express.Router();

const sameKey = (given, expected) => {
  const a = crypto.createHash('sha256').update(String(given)).digest();
  const b = crypto.createHash('sha256').update(String(expected)).digest();
  return crypto.timingSafeEqual(a, b);
};

let running = false;

router.post('/refresh', async (req, res) => {
  const expected = process.env.DEMO_REFRESH_KEY;
  if (!expected) return res.status(404).json({ message: 'Route not found' });

  const given = req.get('x-demo-key');
  if (!given || !sameKey(given, expected)) return res.status(401).json({ message: 'Wrong or missing demo key' });

  if (running) return res.status(409).json({ message: 'A refresh is already running' });
  running = true;
  try {
    const summary = await refreshDemoData(todayIn(process.env.DEMO_TIMEZONE || 'Asia/Kolkata'));
    console.log('Demo data refreshed:', summary);
    res.json({ message: 'Demo data refreshed', ...summary });
  } catch (error) {
    console.error('Demo refresh failed:', error);
    res.status(500).json({ message: 'Demo refresh failed' });
  } finally {
    running = false;
  }
});

export default router;
