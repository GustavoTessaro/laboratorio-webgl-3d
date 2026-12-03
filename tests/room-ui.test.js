import test from 'node:test';
import assert from 'node:assert/strict';
import { roomClock, formatRoomTime } from '../src/room-ui.js';
import { isRoomCode, normalizeRoomCode } from '../src/temporary-room-access.js';

test('the temporary room clock uses server timestamps and local monotonic elapsed time', () => {
  const clock = roomClock({
    serverUtc: '2026-12-02T10:00:00Z',
    expiresAtUtc: '2026-12-03T10:00:00Z',
  }, 500);
  assert.equal(formatRoomTime(clock, 500), '24:00:00');
  assert.equal(formatRoomTime(clock, 1500), '23:59:59');
  assert.equal(formatRoomTime(clock, clock.deadline + 1000), '00:00:00');
});

test('pasted codes are trimmed and normalized using the same alphabet as the backend', () => {
  assert.equal(normalizeRoomCode('  abcd2345\n'), 'ABCD2345');
  assert.ok(isRoomCode(normalizeRoomCode('  abcd2345\n')));
  assert.equal(isRoomCode('ABCD0123'), false);
  assert.equal(isRoomCode('ABCDI234'), false);
  assert.equal(isRoomCode('ABCDO234'), false);
  assert.equal(isRoomCode('ABCD234'), false);
});
