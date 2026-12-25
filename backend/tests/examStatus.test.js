// The status shown on every page: Upcoming, Ongoing or Completed, by India time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { examStatus } from '../../src/utils/examDay.js';

const exam = (time) => ({ date: '2026-12-21T00:00:00.000Z', time });
const at = (day, clock) => new Date(`${day}T${clock}:00+05:30`);

test('the status follows the session times, not only the day', () => {
  for (const [time, day, clock, expected] of [
    ['FN', '2026-12-20', '23:59', 'Upcoming'],
    ['FN', '2026-12-21', '08:59', 'Upcoming'],
    ['FN', '2026-12-21', '09:00', 'Ongoing'],
    ['FN', '2026-12-21', '11:59', 'Ongoing'],
    ['FN', '2026-12-21', '12:00', 'Completed'],
    ['AN', '2026-12-21', '12:00', 'Upcoming'],
    ['AN', '2026-12-21', '14:00', 'Ongoing'],
    ['AN', '2026-12-21', '17:00', 'Completed'],
    ['AN', '2026-12-22', '00:10', 'Completed'],
  ]) {
    assert.equal(examStatus(exam(time), at(day, clock)), expected, `${time} at ${day} ${clock}`);
  }
});
