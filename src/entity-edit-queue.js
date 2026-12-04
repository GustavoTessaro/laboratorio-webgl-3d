export function createEntityIntent(entity, operationId = crypto.randomUUID()) {
  return { kind: 'create', operationId, entity: structuredClone(entity) };
}

export function discardEntityOperations(operations, id, cancel) {
  for (let index = operations.length - 1; index >= 0; index -= 1) {
    const operation = operations[index];
    if ((operation.entity?.id ?? operation.id) !== id) continue;
    operations.splice(index, 1);
    cancel(operation);
  }
}

export function initialRoomSeed(entities, provisionalCreations) {
  const creations = [];
  const snapshots = entities.map((entity) => {
    const operation = provisionalCreations.get(entity.id);
    if (!operation) return entity;
    creations.push({ operationId: operation.operationId, entityId: entity.id });
    return operation.entity;
  });
  return { snapshots, creations };
}

// Rendering can replay later local gestures only on their exact authored base.
// The server alone decides whether changes can merge on a different base.
export function createEntityEditJournal(equal) {
  const outstanding = new Set();
  return {
    track(operation) { outstanding.add(operation); },
    has(operation) { return outstanding.has(operation); },
    finish(operation) { outstanding.delete(operation); },
    clear() { outstanding.clear(); },
    discardEntity(id) {
      for (const operation of outstanding) if (operation.entity.id === id) outstanding.delete(operation);
    },
    hasEarlier(operation) {
      for (const current of outstanding) {
        if (current === operation) break;
        if (current.entity.id === operation.entity.id) return true;
      }
      return false;
    },
    project(confirmed) {
      let visible = confirmed;
      for (const { before, entity } of outstanding) {
        if (before.id === confirmed.id && equal(visible, before)) {
          visible = { ...entity, lastEditor: confirmed.lastEditor };
        }
      }
      return visible;
    },
  };
}

export async function deliverEntityEdit(client, operation, exists) {
  const { entity, before, final, isCurrent } = operation;
  if (isCurrent && !isCurrent()) return { status: 'obsolete' };
  if (operation.canSend && !operation.canSend()) return { status: 'obsolete' };
  if (!client?.connected) return { status: 'offline' };
  if (!exists(entity.id)) return { status: 'removed' };
  const connectionId = client.connection.connectionId;
  const stillConnected = () => client.connected && client.connection.connectionId === connectionId;
  const lock = await client.acquireEditLock(entity.id);
  if (!stillConnected()) return { status: 'offline' };
  if (!lock.granted) return { status: 'locked', lock };
  if (isCurrent && !isCurrent()) return { status: 'obsolete', acquired: true };
  if (!exists(entity.id)) return { status: 'removed', acquired: true };
  if (operation.canSend && !operation.canSend()) return { status: 'obsolete', acquired: true };
  operation.onSending?.();
  await client.updateEntity({ before, after: entity, final });
  return { status: stillConnected() ? 'sent' : 'offline', acquired: true };
}
