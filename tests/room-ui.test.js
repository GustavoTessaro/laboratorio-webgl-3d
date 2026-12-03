import test from 'node:test';
import assert from 'node:assert/strict';
import { roomClock, formatRoomTime, expirationWarning } from '../src/room-ui.js';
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

test('expiration warns once at each threshold and skips older thresholds after a suspended tab', () => {
  let previous = Infinity;
  for (const minutes of [30, 15, 5, 1]) {
    previous = expirationWarning(minutes * 60_000, previous);
    assert.equal(previous, minutes);
    assert.equal(expirationWarning(minutes * 60_000 - 5_000, previous), null);
  }
  assert.equal(expirationWarning(4 * 60_000), 5);
  assert.equal(expirationWarning(40_000), 1);
  assert.equal(expirationWarning(0), null);
});
