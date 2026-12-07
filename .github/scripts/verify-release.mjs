import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

function publicUrl(value, pathname) {
  const url = new URL(value);
  assert(url.protocol === 'https:' && url.pathname === pathname &&
    !url.username && !url.password && !url.search && !url.hash, 'URL pública inválida.');
  return url;
}

export async function verifyBackend(origin, release, { attempts = 18, wait = delay, request = fetch } = {}) {
  for (let remaining = attempts; remaining > 0; remaining--) {
    let status;
    try {
      const get = async (path) => {
        const url = new URL(path, origin);
        url.searchParams.set('release', release.revision);
        const response = await request(url, { signal: AbortSignal.timeout(5000), redirect: 'error' });
        return response.ok ? response.json() : null;
      };
      const live = await get('/health/live');
      if (live?.status === 'alive') status = await get('/');
      if (status?.revision === release.revision && status.protocolVersion === release.protocolVersion &&
          status.sceneSchemaVersion === release.sceneSchemaVersion &&
          (await get('/health/ready'))?.status === 'ready') return;
    } catch {
      // A starting instance can temporarily reject requests.
    }
    if (status?.revision === release.revision && (status.protocolVersion !== release.protocolVersion ||
          status.sceneSchemaVersion !== release.sceneSchemaVersion))
      throw new Error('O protocolo ou schema de cena do backend publicado é incompatível.');
    if (remaining > 1) await wait(10000);
  }
  throw new Error('Backend indisponível ou revisão esperada não encontrada.');
}

async function run(command) {
  const hub = publicUrl(process.env.VITE_COLLABORATION_URL, '/hubs/laboratory');
  const revision = process.env.RELEASE_SHA;
  assert(/^[a-f0-9]{40}$/.test(revision ?? ''), 'SHA de publicação inválido.');
  if (command === 'prepare') {
    const { COLLABORATION_PROTOCOL_VERSION } = await import('../../src/collaboration-protocol.js');
    const { SCENE_SCHEMA_VERSION } = await import('../../src/scene-schema.js');
    const contracts = await readFile('backend/Laboratorio.Collaboration/Contracts/CollaborationContracts.cs', 'utf8');
    assert.equal(Number(contracts.match(/public const int Version = (\d+);/)?.[1]),
      COLLABORATION_PROTOCOL_VERSION, 'Protocolos do frontend e do backend divergentes.');
    const seed = await readFile('backend/Laboratorio.Collaboration/Services/SceneSeed.cs', 'utf8');
    assert.equal(Number(seed.match(/public const int CurrentSchema = (\d+);/)?.[1]), SCENE_SCHEMA_VERSION);
    await writeFile(join(process.env.RUNNER_TEMP, 'webgl-release.json'),
      JSON.stringify({ revision, protocolVersion: COLLABORATION_PROTOCOL_VERSION, sceneSchemaVersion: SCENE_SCHEMA_VERSION }));
    return;
  }

  const release = JSON.parse(await readFile('release/frontend/release.json', 'utf8'));
  assert.equal(release.revision, revision, 'Artefato de outra revisão.');
  assert(Number.isSafeInteger(release.protocolVersion) && release.protocolVersion > 0);
  assert(Number.isSafeInteger(release.sceneSchemaVersion) && release.sceneSchemaVersion > 0);
  if (command === 'artifact') return;
  if (command === 'backend') return verifyBackend(hub.origin, release);
  assert.equal(command, 'published');
  await verifyBackend(hub.origin, release, { attempts: 3 });

  const frontend = publicUrl(process.env.FRONTEND_ORIGIN, '/');
  for (let attempt = 0; attempt < 6; attempt++) {
    let deployed;
    try {
      const manifest = new URL('/release.json?check=' + Date.now(), frontend);
      const response = await fetch(manifest, { signal: AbortSignal.timeout(5000), redirect: 'error' });
      if (response.ok) deployed = await response.json();
    } catch {
      // Static content can take a short time to propagate.
    }
    if (deployed?.revision === revision && deployed.protocolVersion === release.protocolVersion &&
        deployed.sceneSchemaVersion === release.sceneSchemaVersion) {
      const root = await fetch(frontend, { signal: AbortSignal.timeout(5000), redirect: 'error' });
      assert(root.ok && root.headers.get('content-type')?.includes('text/html'), 'Página pública indisponível.');
      const negotiation = await fetch(new URL('/hubs/laboratory/negotiate?negotiateVersion=1', hub), {
        method: 'POST', headers: { Origin: frontend.origin },
        signal: AbortSignal.timeout(5000), redirect: 'error',
      });
      assert(negotiation.ok && negotiation.headers.get('access-control-allow-origin') === frontend.origin,
        'Negociação SignalR ou CORS indisponível.');
      assert((await negotiation.json()).availableTransports?.length, 'Nenhum transporte SignalR disponível.');
      return;
    }
    if (attempt < 5) await delay(5000);
  }
  throw new Error('A revisão esperada do frontend não foi encontrada.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await run(process.argv[2]);
  } catch (error) {
    console.error(error.code === 'ERR_ASSERTION' ? error.message.split('\n')[0] :
      error.constructor === Error ? error.message : 'Falha ao validar a publicação.');
    process.exitCode = 1;
  }
}
