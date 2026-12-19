// Unit tests for the mixed-seating planner.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planRooms, planMixedSeating, seatLabel, ROW_WIDTH } from '../utils/mixedSeating.js';

const group = (key, n) => ({ key, students: Array.from({ length: n }, (_, i) => `${key}-${i + 1}`) });
const room = (id, capacity) => ({ _id: id, capacity });

// Same-paper pairs side by side or front-to-back, counted from the plan itself.
function clashes(plan) {
  const byRoom = new Map();
  for (const s of plan.seats) {
    if (!byRoom.has(s.room)) byRoom.set(s.room, new Map());
    const row = s.seatNumber.charCodeAt(0) - 65;
    const col = Number(s.seatNumber.slice(1)) - 1;
    byRoom.get(s.room).set(row * ROW_WIDTH + col, s.group);
  }
  let n = 0;
  for (const seats of byRoom.values()) {
    for (const [i, g] of seats) {
      if (i % ROW_WIDTH > 0 && seats.get(i - 1) === g) n++;
      if (seats.get(i - ROW_WIDTH) === g) n++;
    }
  }
  return n;
}

test('seat labels go in rows of ten', () => {
  assert.equal(seatLabel(0), 'A1');
  assert.equal(seatLabel(9), 'A10');
  assert.equal(seatLabel(10), 'B1');
  assert.equal(seatLabel(25), 'C6');
});

test('two equal papers form a checkerboard with no clashes and no empty seats', () => {
  const plan = planRooms([group('OS', 20), group('DB', 20)], [room('R1', 40)]);
  assert.equal(plan.seats.length, 40);
  assert.equal(plan.sameNeighbours, 0);
  assert.equal(clashes(plan), 0);
  assert.equal(plan.emptySeats, 0);
  assert.deepEqual(plan.seats.slice(0, 4).map((s) => s.group), ['OS', 'DB', 'OS', 'DB']);
});

test('every student is seated exactly once, and no seat is used twice', () => {
  const groups = [group('A', 37), group('B', 23), group('C', 11)];
  const plan = planMixedSeating(groups, [room('R1', 30), room('R2', 30), room('R3', 30)]);
  const students = plan.seats.map((s) => s.student);
  assert.equal(students.length, 71);
  assert.equal(new Set(students).size, 71);
  const seatKeys = plan.seats.map((s) => `${s.room}/${s.seatNumber}`);
  assert.equal(new Set(seatKeys).size, seatKeys.length);
});

test('the reported clash count matches the actual layout', () => {
  const plan = planMixedSeating([group('A', 50), group('B', 10)], [room('R1', 30), room('R2', 30)]);
  assert.equal(plan.sameNeighbours, clashes(plan));
});

test('uneven papers use spare seats as gaps instead of clashing', () => {
  // 30 + 6 students in 60 seats: enough room to keep everyone apart.
  const plan = planMixedSeating([group('A', 30), group('B', 6)], [room('R1', 30), room('R2', 30)]);
  assert.equal(plan.seats.length, 36);
  assert.equal(clashes(plan), 0);
  assert.ok(plan.emptySeats > 0);
});

test('a single room gets an extra room added when that avoids clashes', () => {
  // 15 + 5 fit in R1 (20 seats) only with clashes; adding R2 removes them.
  const plan = planMixedSeating([group('A', 15), group('B', 5)], [room('R1', 20), room('R2', 20)]);
  assert.equal(plan.sameNeighbours, 0);
  assert.deepEqual(plan.roomsUsed, ['R1', 'R2']);
});

test('no extra rooms are used when the first ones already work', () => {
  const plan = planMixedSeating([group('A', 10), group('B', 10)], [room('R1', 20), room('R2', 20)]);
  assert.deepEqual(plan.roomsUsed, ['R1']);
});

test('when clashes cannot be avoided, everyone is still seated and clashes are counted', () => {
  const plan = planMixedSeating([group('A', 25), group('B', 5)], [room('R1', 30)]);
  assert.equal(plan.seats.length, 30);
  assert.ok(plan.sameNeighbours > 0);
  assert.equal(plan.sameNeighbours, clashes(plan));
});

test('three papers mix with no clashes', () => {
  const plan = planMixedSeating([group('A', 14), group('B', 13), group('C', 13)], [room('R1', 40)]);
  assert.equal(plan.seats.length, 40);
  assert.equal(clashes(plan), 0);
});

test('too many students is an error', () => {
  assert.throws(() => planMixedSeating([group('A', 31)], [room('R1', 30)]), /Not enough seats/);
});
