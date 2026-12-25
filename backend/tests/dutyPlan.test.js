// Smart Allocate's plan: the right staff for each room, one room per person.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planDuties } from '../../src/utils/dutyPlan.js';

const person = (facultyId, designation) => ({ facultyId, facultyName: `Name ${facultyId}`, designation });
const place = (room, students) => ({ room, exam: 'exam', students });

test('each room gets staff for its size and nobody gets two rooms', () => {
  const staff = [
    person('F1', 'Faculty'), person('F2', 'faculty'), person('F3', 'faculty'),
    person('L1', 'Lab Technician'), person('L2', 'lab technician'), person('L3', 'lab technician'),
  ];
  const { duties, missing } = planDuties([place('A', 24), place('B', 36), place('C', 37)], staff);
  const kinds = (room) => duties.filter((d) => d.room === room).map((d) => d.designation).sort();

  assert.equal(missing, 0);
  assert.deepEqual(kinds('A'), ['faculty']);
  assert.deepEqual(kinds('B'), ['faculty', 'lab technician']);
  assert.deepEqual(kinds('C'), ['faculty', 'lab technician', 'lab technician']);
  assert.equal(new Set(duties.map((d) => d.facultyId)).size, 6);
});

test('empty places are counted when there are too few staff', () => {
  const { duties, missing } = planDuties([place('A', 40), place('B', 40)], [person('F1', 'faculty'), person('L1', 'lab technician')]);
  assert.equal(duties.length, 2);
  assert.equal(missing, 4);
});
