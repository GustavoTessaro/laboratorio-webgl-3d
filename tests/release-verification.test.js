import assert from 'node:assert/strict';
import test from 'node:test';
import { verifyBackend } from '../.github/scripts/verify-release.mjs';

import { COLLABORATION_PROTOCOL_VERSION } from '../src/collaboration-protocol.js';
import { SCENE_SCHEMA_VERSION } from '../src/scene-schema.js';

const release = { version: '2.2.0', revision: 'a'.repeat(40),
  protocolVersion: COLLABORATION_PROTOCOL_VERSION, sceneSchemaVersion: SCENE_SCHEMA_VERSION };
const origin = 'https://laboratory.example';
const result = (status, data) => new Response(JSON.stringify(data), { status });

test('deployment waits for both the selected backend revision and its readiness', async () => {
  const paths = [];
  const waits = [];
  let attempt = 0;
  await verifyBackend(origin, release, {
    attempts: 3,
    wait: async (milliseconds) => waits.push(milliseconds),
    async request(url, options) {
      assert.equal(options.redirect, 'error');
      assert.equal(url.searchParams.get('release'), release.revision);
      paths.push(url.pathname);
      if (url.pathname === '/health/live') {
        attempt++;
        return result(200, { status: 'alive' });
      }
      if (url.pathname === '/') {
        return result(200, attempt === 1 ? { ...release, revision: 'b'.repeat(40) } : release);
      }
      return result(attempt === 2 ? 503 : 200, { status: attempt === 2 ? 'unavailable' : 'ready' });
    },
  });
  assert.deepEqual(paths, ['/health/live', '/', '/health/live', '/', '/health/ready',
    '/health/live', '/', '/health/ready']);
  assert.deepEqual(waits, [10000, 10000]);
});

test('an incompatible version, protocol or schema at the expected SHA stops immediately', async () => {
  for (const mismatch of [{ version: '2.1.1' }, { version: undefined },
    { protocolVersion: COLLABORATION_PROTOCOL_VERSION - 1 }, { sceneSchemaVersion: SCENE_SCHEMA_VERSION - 1 }]) {
    let calls = 0;
    await assert.rejects(verifyBackend(origin, release, {
      wait: async () => assert.fail('deve falhar sem outra tentativa'),
      async request(url) {
        calls++;
        return url.pathname === '/health/live'
          ? result(200, { status: 'alive' })
          : result(200, { ...release, ...mismatch });
      },
    }), /incompatível/);
    assert.equal(calls, 2);
  }
});

test('failed connectivity exhausts a bounded number of attempts', async () => {
  let calls = 0;
  let waits = 0;
  await assert.rejects(verifyBackend(origin, release, {
    attempts: 3,
    wait: async () => { waits++; },
    async request() {
      calls++;
      throw new Error('transport temporarily unavailable');
    },
  }), /indisponível/);
  assert.equal(calls, 3);
  assert.equal(waits, 2);
});
