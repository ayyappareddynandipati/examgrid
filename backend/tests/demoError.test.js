// Unit tests for the message shown when a demo login fails (used by the frontend).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { demoErrorMessage } from '../../src/utils/demoError.js';

const REFUSED = 'This demo is not available right now. Please try another role.';

test('a refused demo login asks the visitor to try another role', () => {
  for (const status of [400, 401, 403, 429, 500]) {
    assert.equal(demoErrorMessage({ response: { status } }), REFUSED, `status ${status}`);
  }
});

test('only a server that does not answer is called "waking up"', () => {
  // No response at all (offline, timeout), or the host answering for a silent server.
  const silent = [{ code: 'ERR_NETWORK' }, { code: 'ECONNABORTED' }, undefined, ...[502, 503, 504].map((status) => ({ response: { status } }))];
  for (const error of silent) assert.match(demoErrorMessage(error), /server may be waking up/);
});
