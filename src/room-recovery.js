import { AbortError, TimeoutError } from '@microsoft/signalr';
import { classifyRoomFailure } from './room-operation-result.js';

export const ROOM_RETRY_DELAYS = [1000, 2000, 4000, 8000, 16000, 30000];
export const ROOM_RECOVERY_TIMEOUT = 120000;

export function classifyJoinFailure(error, invocation = false) {
  if (error instanceof AbortError || error?.name === 'AbortError') return 'cancelled';
  if (error instanceof TimeoutError || error?.name === 'TimeoutError') return 'timeout';
  const { status, terminal } = classifyRoomFailure(error, false);
  if (terminal || status === 'transient' || status === 'ambiguous' || status === 'rate') return status;
  if (error?.statusCode === 408 || error?.statusCode === 429 || error?.statusCode >= 500) return 'offline';
  if (error?.statusCode >= 400) return 'validation';
  return error?.joinOutcome ?? (invocation ? 'ambiguous' : 'invalid');
}

export async function untilAborted(task, signal) {
  signal.throwIfAborted();
  let cancel;
  try {
    return await Promise.race([task, new Promise((_, reject) => {
      cancel = () => reject(signal.reason);
      signal.addEventListener('abort', cancel, { once: true });
    })]);
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}

function waitForRetry(ms, signal) {
  let timer;
  return untilAborted(new Promise((resolve) => { timer = setTimeout(resolve, ms); }), signal)
    .finally(() => clearTimeout(timer));
}

export async function recoverRoom(join, {
  signal, onWaiting, canRetry, retryDelays = ROOM_RETRY_DELAYS, wait = waitForRetry,
}) {
  for (let index = 0; ; index += 1) {
    signal.throwIfAborted();
    try {
      return await join();
    } catch (error) {
      signal.throwIfAborted();
      const outcome = classifyJoinFailure(error);
      if (!canRetry() || index >= retryDelays.length ||
          !['transient', 'offline', 'timeout', 'ambiguous', 'rate'].includes(outcome)) throw error;
      onWaiting(outcome);
      const cooldown = classifyRoomFailure(error).retryAfterMs ?? 0;
      await untilAborted(wait(Math.max(retryDelays[index], cooldown), signal), signal);
    }
  }
}
