export function classifyRoomFailure(error, sameConnection = true) {
  const message = error?.message ?? '';
  const known = /\[ROOM:(capacity|validation|conflict|transient|ambiguous|protocol)\] (.*)/s.exec(message);
  if (known) {
    const [, status, detail] = known;
    return { status, message: detail, terminal: !['transient', 'ambiguous'].includes(status) };
  }
  return { status: sameConnection ? 'ambiguous' : 'offline', message, terminal: false };
}
