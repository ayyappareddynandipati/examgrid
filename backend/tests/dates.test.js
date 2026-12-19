// Unit tests for the exam date helper. Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toUtcDay } from '../utils/dates.js';

const day = (value) => toUtcDay(value)?.toISOString();
const DEC_21 = '2026-12-21T00:00:00.000Z';

test('yyyy-mm-dd text', () => assert.equal(day('2026-12-21'), DEC_21));
test('ISO timestamp keeps its calendar day', () => assert.equal(day('2026-12-21T18:30:00.000Z'), DEC_21));
test('dd-mm-yyyy text', () => assert.equal(day('21-12-2026'), DEC_21));
test('dd/mm/yyyy text', () => assert.equal(day('21/12/2026'), DEC_21));
test('ambiguous 05/06/2026 is read day first', () => assert.equal(day('05/06/2026'), '2026-06-05T00:00:00.000Z'));
test('"21 Dec 2026" text', () => assert.equal(day('21 Dec 2026'), DEC_21));
test('Excel date number (46377 = 21 Dec 2026)', () => assert.equal(day(46377), DEC_21));
test('Date object', () => assert.equal(day(new Date(DEC_21)), DEC_21));
test('rubbish and empty values give null', () => {
  for (const bad of ['', null, undefined, 'tomorrow', '31-31-2026']) assert.equal(toUtcDay(bad), null, String(bad));
});
