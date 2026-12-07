import { classifyRoomFailure } from './room-operation-result.js';

export function createRoomSettingsSession({ initial, change, equal, stateValue, render, send, onError, timers = globalThis }) {
  let confirmed = initial;
  let revision = -1;
  let preview = null;
  let remote = false;
  let online = false;
  let epoch = 0;
  let connectionEpoch = 0;
  let sending = false;
  let retryAt = 0;
  let rateRetries = 0;
  let retryTimer;
  const queued = [];

  function view(includePreview = true) {
    let settings = confirmed;
    for (const command of queued) {
      try { settings = change(settings, command); } catch { /* The server will validate the queued command. */ }
    }
    if (includePreview && preview) {
      try { settings = change(settings, preview); } catch { /* A concurrent edit can invalidate a preview. */ }
    }
    return settings;
  }

  function refresh() { render(view()); }

  function accept(state) {
    if (!state || state.revision < revision) return false;
    revision = state.revision;
    confirmed = stateValue(state);
    refresh();
    return true;
  }

  async function flush() {
    if (sending || !online || !queued.length || retryTimer !== undefined) return;
    const remaining = retryAt - timers.performance.now();
    if (remaining > 0) {
      retryTimer = timers.setTimeout(() => {
        retryTimer = undefined;
        void flush();
      }, remaining);
      return;
    }
    sending = true;
    const version = epoch;
    try {
      while (version === epoch && online && queued.length) {
        const command = queued[0];
        const connection = connectionEpoch;
        try {
          const state = await send(command);
          if (version !== epoch || connection !== connectionEpoch) return;
          queued.shift();
          rateRetries = 0;
          if (!accept(state)) refresh();
        } catch (error) {
          if (version !== epoch || connection !== connectionEpoch || !online) return;
          const result = classifyRoomFailure(error);
          if (result.status === 'rate') {
            const backoff = 2000 * 2 ** Math.min(rateRetries, 4);
            rateRetries = Math.min(rateRetries + 1, 4);
            retryAt = timers.performance.now() + Math.max(backoff, result.retryAfterMs);
            onError(result.message, result);
            return;
          }
          queued.shift();
          rateRetries = 0;
          onError(result.message, result);
          refresh();
        }
      }
    } finally {
      sending = false;
      if (online && queued.length) void flush();
    }
  }

  return {
    get confirmed() { return confirmed; },
    get draft() { return preview; },
    get shared() { return remote; },
    get pending() { return sending || queued.length > 0; },
    replaceLocal(settings, preservePreview = false) {
      if (remote) throw new Error('A sala compartilhada exige confirmação do servidor.');
      if (!preservePreview) preview = null;
      confirmed = settings;
      refresh();
    },
    accept(state) { accept(state); },
    resume(state, ready = true) {
      remote = true;
      online = ready;
      accept(state);
      if (online) void flush();
    },
    activate() {
      if (!remote) return;
      online = true;
      void flush();
    },
    pause() {
      timers.clearTimeout(retryTimer);
      retryTimer = undefined;
      online = false;
      connectionEpoch += 1;
      revision = -1;
      preview = null;
      refresh();
    },
    leave() {
      timers.clearTimeout(retryTimer);
      retryTimer = undefined;
      retryAt = 0;
      rateRetries = 0;
      confirmed = view(false);
      preview = null;
      remote = online = false;
      revision = -1;
      epoch += 1;
      queued.length = 0;
      refresh();
    },
    preview(command) {
      change(view(false), command);
      preview = command;
      refresh();
    },
    cancel() {
      if (!preview) return;
      preview = null;
      refresh();
    },
    commit(command) {
      preview = null;
      const current = view(false);
      let next;
      try {
        next = change(current, command);
      } catch (error) {
        refresh();
        throw error;
      }
      if (!equal(current, next)) {
        if (remote) queued.push(command);
        else confirmed = next;
      }
      refresh();
      void flush();
    },
  };
}
