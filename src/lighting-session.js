import { changeLighting, DEFAULT_LIGHTING, sameLighting } from './graphics/lighting-settings.js';
import { createRoomSettingsSession } from './room-settings-session.js';

export function createLightingSession(handlers) {
  const session = createRoomSettingsSession({
    ...handlers,
    initial: DEFAULT_LIGHTING,
    change: (settings, { group, patch }) => changeLighting(settings, group, patch),
    equal: sameLighting,
    stateValue: (snapshot) => snapshot.settings,
  });
  const { preview, commit } = session;
  session.preview = (group, patch) => preview({ group, patch });
  session.commit = (group, patch) => commit({ group, patch });
  return session;
}
