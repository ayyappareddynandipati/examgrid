// Unit tests for the invigilator's seat chart layout (used by the frontend).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seatChart } from '../../src/utils/seatChart.js';
import { planMixedSeating, seatLabel } from '../utils/mixedSeating.js';

const seats = (...labels) => labels.map((seatNumber) => ({ seatNumber }));

test('seats keep the real rows and columns of the room, whatever order they arrive in', () => {
  const twelve = Array.from({ length: 12 }, (_, i) => ({ seatNumber: seatLabel(i) }));
  const { rows, columns } = seatChart([...twelve].reverse());
  assert.equal(columns, 10);
  assert.deepEqual(rows.map((r) => r.label), ['A', 'B']);
  assert.deepEqual(rows[0].seats.map((s) => s.seatNumber), ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10']);
  assert.deepEqual(rows[1].seats.map((s) => [s.seatNumber, s.column]), [['B1', 1], ['B2', 2]]);
});

test('an empty seat stays empty, so the seats after it do not move', () => {
  const { rows, columns } = seatChart(seats('B4', 'A3', 'A1'));
  assert.deepEqual(rows[0].seats.map((s) => s.column), [1, 3]);
  assert.deepEqual(rows[1].seats.map((s) => s.column), [4]);
  assert.equal(columns, 4);
});

test('a full room shows ten seats on every line, and a small room only the seats it has', () => {
  const room = (n) => seatChart(Array.from({ length: n }, (_, i) => ({ seatNumber: seatLabel(i) })));
  const lines = ({ rows }) => rows.map((r) => `${r.label}${r.seats.length}`);
  assert.deepEqual(lines(room(30)), ['A10', 'B10', 'C10']);
  assert.equal(room(30).columns, 10);
  assert.deepEqual(lines(room(5)), ['A5']);
  assert.equal(room(5).columns, 5);
});

test('mixed seating: every seat is drawn at its own number, also when seats are left empty', () => {
  // Far more of one paper, so the planner leaves gaps between its students.
  const group = (key, n) => ({ key, students: Array.from({ length: n }, (_, i) => `${key}${i}`) });
  const { seats: plan } = planMixedSeating([group('X', 12), group('Y', 3)], [{ _id: 'room', capacity: 30 }]);
  const drawn = seatChart(plan).rows.flatMap((r) => r.seats.map((s) => [`${r.label}${s.column}`, s.student]));
  assert.equal(drawn.length, 15);
  assert.deepEqual(new Map(drawn), new Map(plan.map((s) => [s.seatNumber, s.student]).sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }))));
  const last = Math.max(...plan.map((s) => (s.seatNumber.charCodeAt(0) - 65) * 10 + Number(s.seatNumber.slice(1))));
  assert.ok(last > 15, 'this plan really has empty seats');
});

test('a seat number without a row letter or number does not break the chart', () => {
  const { rows } = seatChart([...seats('A2', '7', 'X'), {}]);
  assert.equal(rows.flatMap((r) => r.seats).length, 4);
  const taken = rows.flatMap((r) => r.seats.map((s) => `${r.label}/${s.column}`));
  assert.equal(new Set(taken).size, 4, 'no two seats share one place');
});

test('an empty room gives an empty chart', () => {
  assert.deepEqual(seatChart([]), { rows: [], columns: 0 });
});
