// The status shown on every page: Upcoming, Ongoing or Completed, by India time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attendanceClosed, examStatus } from '../../src/utils/examDay.js';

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

test('attendance is open from 30 minutes before the session until it ends', () => {
  for (const [time, clock, expected] of [
    ['FN', '08:29', 'Attendance opens at 8:30 AM, 30 minutes before the exam'],
    ['FN', '08:30', null],
    ['FN', '11:59', null],
    ['FN', '12:00', 'Attendance closed at 12:00 PM. Ask the exam cell to change it.'],
    ['AN', '13:29', 'Attendance opens at 1:30 PM, 30 minutes before the exam'],
    ['AN', '13:30', null],
    ['AN', '16:59', null],
    ['AN', '17:00', 'Attendance closed at 5:00 PM. Ask the exam cell to change it.'],
  ]) {
    assert.equal(attendanceClosed(exam(time), at('2026-12-21', clock)), expected, `${time} at ${clock}`);
  }
});
