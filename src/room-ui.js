import { normalizeRoomCode, temporaryInviteUrl } from './temporary-room-access.js';
import { readSceneFile, checkSharedSceneSize, sceneSummary } from './scene-import.js';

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
    submit.textContent = busy ? 'Aguarde…' : locked ? 'Reconectar à sala' :
      create ? 'Criar sala' : join ? 'Entrar com código' : 'Entrar na sala pública';
  }

  mode.addEventListener('change', sync, { signal });
  seedType.addEventListener('change', sync, { signal });
  seedFile.addEventListener('change', async () => {
    const current = ++fileGeneration;
    seed = null;
    sync();
    seedStatus.textContent = '';
    if (!seedFile.files[0]) return;
    seedStatus.textContent = 'Validando arquivo…';
    try {
      const { raw, snapshot } = await readSceneFile(seedFile.files[0]);
      checkSharedSceneSize(raw);
      if (fileGeneration !== current) return;
      seed = raw;
      seedStatus.textContent = sceneSummary(snapshot) + '. A cena individual será preservada se a criação falhar.';
    } catch (error) {
      if (fileGeneration === current) seedStatus.textContent = error.message;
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
      message.textContent = 'Verificando disponibilidade de salas temporárias…';
      try {
        const status = await loader(signal);
        if (id !== checkId || signal.aborted) return;
        available = status.enabled;
        seedSupported = status.seedVersion === 1;
        if (status.capacity) dialog.querySelector('[data-room-create-capacity]').textContent = status.capacity;
        message.textContent = !available ? 'Salas temporárias indisponíveis. Você pode usar o modo individual ou a sala pública.' :
          status.creationPaused ? 'Novas salas temporárias estão suspensas. Convites existentes continuam válidos até o vencimento.' : '';
      } catch {
        if (id !== checkId || signal.aborted) return;
        available = false;
        message.textContent = 'Não foi possível consultar as salas temporárias. Você pode continuar no modo individual.';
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

export function bindRoomPanel(root, { onManagementChange, onExpired, onCloseRoom }, signal) {
  const panel = root.querySelector('[data-active-room]');
  const temporary = root.querySelector('[data-active-temporary]');
  const name = root.querySelector('[data-active-room-name]');
  const code = root.querySelector('[data-active-room-code]');
  const time = root.querySelector('[data-room-remaining]');
  const occupancy = root.querySelector('[data-room-occupancy]');
  const management = root.querySelector('[data-room-management]');
  const feedback = root.querySelector('[data-room-copy-message]');
  const warning = root.querySelector('[data-room-expiration-warning]');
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
      warningText.textContent = `A sala será encerrada em até ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}. ` +
        'Exporte a cena se quiser guardá-la para depois.';
    }
  }

  async function copy(value, label) {
    if (!value) return;
    const current = active?.roomId;
    let text;
    try {
      await navigator.clipboard.writeText(value);
      text = label + ' copiado.';
    } catch {
      text = 'Não foi possível copiar. Selecione o código exibido e copie manualmente.';
    }
    if (active?.roomId === current && !signal.aborted) feedback.textContent = text;
  }

  root.querySelector('[data-copy-room-code]').addEventListener('click', () => void copy(active?.code, 'Código'), { signal });
  root.querySelector('[data-copy-room-link]').addEventListener('click', () => {
    if (!active?.code) return;
    void copy(temporaryInviteUrl(location.href, active), 'Convite');
  }, { signal });
  close.addEventListener('click', async () => {
    if (closing || management.hidden || !active) return;
    if (!window.confirm('Encerrar a sala para todos? Todos os participantes serão desconectados.')) return;
    const roomId = active.roomId;
    closing = close.disabled = true;
    feedback.textContent = '';
    try { await onCloseRoom(roomId); }
    catch (error) {
      if (active?.roomId === roomId) feedback.textContent = error.message;
    } finally {
      closing = close.disabled = false;
    }
  }, { signal });
  document.addEventListener('visibilitychange', setTime, { signal });
  signal.addEventListener('abort', stop, { once: true });

  return {
    setRoom(snapshot, inviteCode) {
      const previous = active?.roomId;
      active = snapshot ? { roomId: snapshot.roomId, code: inviteCode, capacity: snapshot.participantCapacity } : null;
      panel.hidden = !active;
      temporary.hidden = !snapshot?.temporaryRoom;
      if (previous !== active?.roomId) {
        feedback.textContent = '';
        warning.hidden = true;
        shownWarning = Infinity;
      }
      name.textContent = snapshot?.temporaryRoom?.name ?? 'Sala pública';
      code.textContent = inviteCode ?? '';
      countdown = snapshot?.temporaryRoom ? roomClock(snapshot.temporaryRoom) : null;
      stop();
      if (countdown) {
        setTime();
        if (countdown) timer = setInterval(setTime, 250);
      }
    },
    renderParticipants(participants, ownId, connected) {
      for (const [id, row] of rows) {
        if (participants.has(id)) continue;
        row.remove();
        rows.delete(id);
      }
      empty.hidden = participants.size > 0;
      const emptyText = connected ? 'Você está sozinho nesta sala' : 'Nenhuma conexão ativa';
      if (empty.textContent !== emptyText) empty.textContent = emptyText;
      for (const participant of participants.values()) {
        let row = rows.get(participant.id);
        if (!row) {
          row = document.createElement('li');
          rows.set(participant.id, row);
          list.append(row);
        }
        const label = participant.name + (participant.id === ownId ? ' (você)' : '') +
          (participant.isCreator ? ' · Criador' : '');
        if (row.textContent !== label) row.textContent = label;
      }
      if (active) {
        const text = connected ? `${participants.size}/${active.capacity} participantes` : 'Conexão em recuperação';
        if (occupancy.textContent !== text) occupancy.textContent = text;
      }
      const manager = Boolean(connected && participants.get(ownId)?.isCreator);
      management.hidden = !manager;
      onManagementChange(manager);
    },
  };
}
