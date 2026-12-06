import { COLLABORATION_PROTOCOL_VERSION } from './collaboration-protocol.js';

export const HUB_URL = import.meta.env?.VITE_COLLABORATION_URL?.trim()
  || (import.meta.env?.DEV ? 'http://localhost:5080/hubs/laboratory' : null);

export async function fetchRoomAvailability(signal) {
  if (!HUB_URL) return { enabled: false, chatEnabled: false };
  const response = await fetch(new URL('/', HUB_URL), { signal, cache: 'no-store' });
  if (!response.ok) throw new Error('Colaboração indisponível.');
  const status = await response.json();
  const compatible = status.protocolVersion === COLLABORATION_PROTOCOL_VERSION;
  return {
    enabled: compatible && status.temporaryRoomsEnabled === true,
    creationPaused: status.temporaryRoomCreationEnabled === false,
    capacity: status.temporaryRoomParticipantCapacity,
    seedVersion: status.temporarySceneSeedVersion,
    chatEnabled: compatible && status.chatVersion === 1,
  };
}
