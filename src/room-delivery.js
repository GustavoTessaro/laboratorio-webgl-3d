export function createRoomDelivery({ prepare, apply, onError }) {
  let lifetime = new AbortController();
  let pending;

  return {
    get signal() { return lifetime.signal; },
    reset() {
      lifetime.abort();
      lifetime = new AbortController();
      pending = undefined;
    },
    push(event, value) {
      const { signal } = lifetime;
      function deliver() {
        if (signal.aborted) return;
        const loading = prepare(event, value, signal);
        if (!loading) return apply(event, value);
        return loading.then(() => {
          if (!signal.aborted) apply(event, value);
        });
      }

      let task;
      try {
        task = pending ? pending.then(deliver) : deliver();
      } catch (error) {
        lifetime.abort();
        onError(error);
        return;
      }
      if (!task) return;
      const settled = Promise.resolve(task).catch((error) => {
        if (signal.aborted) return;
        lifetime.abort();
        onError(error);
      }).finally(() => {
        if (pending === settled) pending = undefined;
      });
      pending = settled;
    },
    async drain() {
      const { signal } = lifetime;
      while (!signal.aborted && pending) await pending;
      signal.throwIfAborted();
    },
  };
}

export function prepareCatalogModels(entities, library, isModel, signal) {
  signal.throwIfAborted();
  const missing = new Set();
  for (const { type } of entities) {
    if (isModel(type) && !library.get(type)) missing.add(type);
  }
  if (!missing.size) return;
  const loading = Promise.all(Array.from(missing, (id) => library.load(id)));
  return new Promise((resolve, reject) => {
    const cancel = () => reject(signal.reason);
    signal.addEventListener('abort', cancel, { once: true });
    loading.then(resolve, reject).finally(() => signal.removeEventListener('abort', cancel));
  });
}
