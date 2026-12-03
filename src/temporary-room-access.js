const managementKey = (roomId) => `webgl:room-management:${roomId}`;

export function normalizeRoomCode(code) {
  return String(code ?? '').trim().toUpperCase();
}

export function isRoomCode(code) {
  return /^[A-HJ-NP-Z2-9]{8}$/.test(code);
}

export function createTemporaryRoomRequest(name, displayName) {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const requestSecret = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return { name, displayName, requestSecret, issuedAtUnixSeconds: Math.floor(Date.now() / 1000) };
}

export function temporaryInviteUrl(baseUrl, { code, roomId }) {
  const url = new URL(baseUrl);
  url.hash = new URLSearchParams({ room: roomId, invite: code }).toString();
  return url.href;
}

export function readTemporaryInvite(hash) {
  const fields = new URLSearchParams(hash.replace(/^#/, ''));
  const code = fields.get('invite');
  const roomId = fields.get('room');
  return code && roomId ? { code, roomId } : null;
}

export function rememberManagement(roomId, credential) {
  try { globalThis.localStorage?.setItem(managementKey(roomId), credential); }
  catch { /* The private creation response remains available to the caller. */ }
}

export function managementFor(roomId) {
  try { return globalThis.localStorage?.getItem(managementKey(roomId)) ?? null; }
  catch { return null; }
}
