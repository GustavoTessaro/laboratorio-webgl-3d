import { normalizeRoomCode, temporaryInviteUrl } from './temporary-room-access.js';
import { readSceneFile, checkSharedSceneSize, sceneFileMessage, sceneSummary } from './scene-import.js';
import { backendErrorKey, i18n, t } from './i18n/index.js';
import { SCENE_SCHEMA_VERSION } from './scene-schema.js';

export function roomClock(info, now = performance.now()) {
  const remaining = Math.max(0, Date.parse(info.expiresAtUtc) - Date.parse(info.serverUtc));
  return { deadline: now + remaining };
}

export function formatRoomTime(clock, now = performance.now()) {
  const remaining = Math.max(0, Math.ceil((clock.deadline - now) / 1000));
  const units = [Math.floor(remaining / 3600), Math.floor(remaining / 60) % 60, remaining % 60];
  return units.map((value) => String(value).padStart(2, '0')).join(':');
}

export function expirationWarning(remainingMs, previous = Infinity) {
  if (remainingMs <= 0) return null;
  const minutes = [1, 5, 15, 30].find((limit) => remainingMs <= limit * 60_000);
  return minutes < previous ? minutes : null;
}

export function bindRoomDialog(dialog, signal) {
  const mode = dialog.querySelector('#collaboration-mode');
  const submit = dialog.querySelector('[type="submit"]');
  const name = dialog.querySelector('#temporary-room-name');
  const code = dialog.querySelector('#temporary-room-code');
  const displayName = dialog.querySelector('#collaboration-name');
  const seedType = dialog.querySelector('#temporary-scene-source');
  const seedFile = dialog.querySelector('#temporary-scene-file');
  const seedStatus = dialog.querySelector('[data-room-seed-status]');
  let seed;
  let seedSupported = false;
  let fileGeneration = 0;
  const message = dialog.querySelector('[data-room-availability]');
  let available = false;
  let busy = false;
  let locked = false;
  let checking = false;
  let checkId = 0;
  let invitation;
  let availabilityKey;
  let capacity;
  let describeSeed = () => '';

  function sync() {
    const create = mode.value === 'create';
    const join = mode.value === 'join';
    const fromFile = create && seedType.value === 'file';
    dialog.querySelector('[data-room-seed-file]').hidden = !fromFile;
    dialog.querySelector('[data-room-create]').hidden = !create;
    dialog.querySelector('[data-room-join]').hidden = !join;
    name.required = create;
    code.required = join;
    mode.disabled = displayName.disabled = name.disabled = code.disabled = busy || locked;
    seedType.disabled = seedFile.disabled = busy || locked;
    for (const option of seedType.options) option.disabled = option.value !== 'empty' && !seedSupported;
    submit.disabled = busy || (!locked && (((create || join) && !available) ||
      (create && seedType.value !== 'empty' && !seedSupported) || (fromFile && !seed)));
    submit.dataset.loading = String(busy);
    translateSubmit();
  }

  function translateSubmit() {
    submit.textContent = t(busy ? 'dialog.wait' : locked ? 'dialog.reconnect' :
      mode.value === 'create' ? 'dialog.create' : mode.value === 'join' ? 'dialog.joinByCode' : 'dialog.joinPublic');
  }
  function showAvailability(key) {
    availabilityKey = key;
    message.textContent = key ? t(key) : '';
    dialog.querySelector('[data-room-create-capacity]').textContent =
      t('interface.roomLifetime', { count: i18n.number(capacity ?? 10) });
  }
  i18n.subscribe(() => {
    translateSubmit();
    showAvailability(availabilityKey);
    seedStatus.textContent = describeSeed();
  }, signal);

  mode.addEventListener('change', sync, { signal });
  seedType.addEventListener('change', sync, { signal });
  seedFile.addEventListener('change', async () => {
    const current = ++fileGeneration;
    seed = null;
    sync();
    const present = (describe) => {
      describeSeed = describe;
      seedStatus.textContent = describeSeed();
    };
    present(() => '');
    if (!seedFile.files[0]) return;
    present(() => t('files.validating'));
    try {
      const { raw, snapshot } = await readSceneFile(seedFile.files[0]);
      checkSharedSceneSize(raw);
      if (fileGeneration !== current) return;
      seed = raw;
      present(() => t('files.seedReady', { summary: sceneSummary(snapshot) }));
    } catch (error) {
      if (fileGeneration === current) present(() => sceneFileMessage(error));
    } finally { if (fileGeneration === current) sync(); }
  }, { signal });
  code.addEventListener('change', () => { code.value = normalizeRoomCode(code.value); }, { signal });
  sync();

  return {
    setInvitation(next) {
      invitation = next;
      if (!next) return;
      mode.value = 'join';
      code.value = normalizeRoomCode(next.code);
      sync();
    },
    open() {
      if (!dialog.open) dialog.showModal();
      if (locked) submit.focus();
      else displayName.focus();
    },
    async refreshAvailability(loader) {
      if (checking) return;
      checking = true;
      available = false;
      sync();
      const id = ++checkId;
      showAvailability('room.checking');
      try {
        const status = await loader(signal);
        if (id !== checkId || signal.aborted) return;
        available = status.enabled;
        seedSupported = status.seedVersion === SCENE_SCHEMA_VERSION;
        capacity = status.capacity || capacity;
        showAvailability(!available ? 'room.unavailable' :
          status.creationPaused ? 'room.creationPaused' : undefined);
      } catch {
        if (id !== checkId || signal.aborted) return;
        available = false;
        showAvailability('room.unavailableCheck');
      } finally {
        checking = false;
        sync();
      }
    },
    setBusy(value) { busy = value; sync(); },
    setLocked(value) { locked = value; sync(); },
    values() {
      const normalized = normalizeRoomCode(code.value);
      return {
        mode: mode.value, displayName: displayName.value.trim(), name: name.value.trim(),
        seedType: seedType.value, seed,
        code: normalized,
        expectedRoomId: normalized === normalizeRoomCode(invitation?.code) ? invitation?.roomId : null,
      };
    },
  };
}

export function bindRoomPanel(root, {
  onManagementChange, onExpired, onCloseRoom, warning = root.querySelector('[data-room-expiration-warning]'),
}, signal) {
  const panel = root.querySelector('[data-active-room]');
  const temporary = root.querySelector('[data-active-temporary]');
  const name = root.querySelector('[data-active-room-name]');
  const code = root.querySelector('[data-active-room-code]');
  const time = root.querySelector('[data-room-remaining]');
  const occupancy = root.querySelector('[data-room-occupancy]');
  const management = root.querySelector('[data-room-management]');
  const feedback = root.querySelector('[data-room-copy-message]');
  const warningText = warning.querySelector('[data-room-expiration-text]');
  const close = root.querySelector('[data-close-temporary-room]');
  const list = root.querySelector('#participant-list');
  const empty = list.firstElementChild;
  const rows = new Map();
  let active;
  let countdown;
  let timer;
  let shownWarning = Infinity;
  let closing = false;
  let feedbackKey;
  let temporaryName;
  let presence;

  function translateWarning() {
    if (warning.hidden || !Number.isFinite(shownWarning)) return;
    warningText.textContent = t('room.warning', { remaining: i18n.unit(shownWarning, 'minute', { unitDisplay: 'long' }) });
  }

  function showFeedback(key) {
    feedbackKey = key;
    feedback.textContent = key ? t(key) : '';
  }

  function stop() {
    clearInterval(timer);
    timer = undefined;
  }

  function setTime() {
    if (!countdown) return;
    const value = formatRoomTime(countdown);
    if (time.textContent !== value) time.textContent = value;
    const remaining = countdown.deadline - performance.now();
    if (remaining <= 0) {
      stop();
      countdown = null;
      const id = active.roomId;
      queueMicrotask(() => onExpired(id));
      return;
    }
    const minutes = expirationWarning(remaining, shownWarning);
    if (minutes !== null) {
      shownWarning = minutes;
      warning.hidden = false;
      warning.dataset.minutes = minutes;
      translateWarning();
    }
  }

  async function copy(value, successKey) {
    if (!value) return;
    const current = active?.roomId;
    let key;
    try {
      await navigator.clipboard.writeText(value);
      key = successKey;
    } catch {
      key = 'room.copyError';
    }
    if (active?.roomId === current && !signal.aborted) showFeedback(key);
  }

  root.querySelector('[data-copy-room-code]').addEventListener('click', () => void copy(active?.code, 'room.codeCopied'), { signal });
  root.querySelector('[data-copy-room-link]').addEventListener('click', () => {
    if (!active?.code) return;
    void copy(temporaryInviteUrl(location.href, active), 'room.inviteCopied');
  }, { signal });
  close.addEventListener('click', async () => {
    if (closing || management.hidden || !active) return;
    if (!window.confirm(t('room.closeConfirm'))) return;
    const roomId = active.roomId;
    closing = close.disabled = true;
    showFeedback();
    try { await onCloseRoom(roomId); }
    catch (error) {
      if (active?.roomId === roomId) showFeedback(backendErrorKey(error));
    } finally {
      closing = close.disabled = false;
    }
  }, { signal });
  document.addEventListener('visibilitychange', setTime, { signal });
  signal.addEventListener('abort', stop, { once: true });

  function translateParticipants({ participants, ownId, connected }) {
    const emptyText = t(connected ? 'room.alone' : 'room.noConnection');
    if (empty.textContent !== emptyText) empty.textContent = emptyText;
    for (const participant of participants.values()) {
      const row = rows.get(participant.id);
      if (!row) continue;
      let label = participant.id === ownId ? t('room.ownLabel', { name: participant.name }) : participant.name;
      if (participant.isCreator) label = t('room.creatorLabel', { name: label });
      if (row.textContent !== label) row.textContent = label;
    }
    if (active) {
      const label = connected ? t('room.occupancy', {
        count: i18n.number(participants.size), capacity: i18n.number(active.capacity),
      }) : t('room.recovering');
      if (occupancy.textContent !== label) occupancy.textContent = label;
    }
  }
  i18n.subscribe(() => {
    name.textContent = temporaryName ?? t('room.public');
    showFeedback(feedbackKey);
    translateWarning();
    if (presence) translateParticipants(presence);
  }, signal);

  return {
    setRoom(snapshot, inviteCode) {
      const previous = active?.roomId;
      active = snapshot ? { roomId: snapshot.roomId, code: inviteCode, capacity: snapshot.participantCapacity } : null;
      panel.hidden = !active;
      temporary.hidden = !snapshot?.temporaryRoom;
      if (previous !== active?.roomId) {
        showFeedback();
        warning.hidden = true;
        shownWarning = Infinity;
      }
      temporaryName = snapshot?.temporaryRoom?.name;
      name.textContent = temporaryName ?? t('room.public');
      code.textContent = inviteCode ?? '';
      countdown = snapshot?.temporaryRoom ? roomClock(snapshot.temporaryRoom) : null;
      stop();
      if (countdown) {
        setTime();
        if (countdown) timer = setInterval(setTime, 250);
      }
    },
    renderParticipants(participants, ownId, connected) {
      presence = { participants, ownId, connected };
      for (const [id, row] of rows) {
        if (participants.has(id)) continue;
        row.remove();
        rows.delete(id);
      }
      empty.hidden = participants.size > 0;
      for (const participant of participants.values()) {
        let row = rows.get(participant.id);
        if (!row) {
          row = document.createElement('li');
          rows.set(participant.id, row);
          list.append(row);
        }
      }
      translateParticipants(presence);
      const manager = Boolean(connected && participants.get(ownId)?.isCreator);
      management.hidden = !manager;
      onManagementChange(manager);
    },
  };
}
