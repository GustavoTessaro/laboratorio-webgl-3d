export function classifyRoomFailure(error, sameConnection = true) {
  const message = error?.message ?? '';
  const rate = /\[ROOM:rate:(\d{1,6})\] (.*)/s.exec(message);
  if (rate) {
    return { status: 'rate', message: rate[2], terminal: false, retryAfterMs: Math.max(1000, Number(rate[1])) };
  }
  const known = /\[ROOM:(capacity|validation|conflict|transient|ambiguous|protocol|expired|closed)\] (.*)/s.exec(message);
  if (known) {
    const [, status, detail] = known;
    return { status, message: detail, terminal: !['transient', 'ambiguous'].includes(status) };
  }
  return { status: sameConnection ? 'ambiguous' : 'offline', message, terminal: false };
}
