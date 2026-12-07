import { cameraTopic } from './cameras.js';
import { geometryTopic } from './geometries.js';
import { transformsTopic } from './transforms.js';
import { animationTopic, trajectoryTopic } from './animation.js';
import { inspectionTopic } from './inspection.js';
import { lightingTopic } from './lighting.js';
import { materialTopic, textureTopic } from './materials.js';
import { modelTopic } from './models.js';
import { particleTopic } from './particles.js';
import { sceneTopic } from './scenes.js';
import { shaderTopic } from './shaders.js';
import { physicsTopic } from './physics.js';

export function createEducationCatalog(topics) {
  const registry = new Map();
  for (const topic of topics) {
    if (registry.has(topic.id)) throw new Error(`Tópico educacional duplicado: ${topic.id}`);
    registry.set(topic.id, topic);
  }
  return { resolve: (id) => registry.get(id) ?? null };
}

export const educationCatalog = createEducationCatalog([
  geometryTopic, transformsTopic, cameraTopic,
  materialTopic, textureTopic, lightingTopic, shaderTopic, particleTopic,
  animationTopic, trajectoryTopic, modelTopic, inspectionTopic, sceneTopic, physicsTopic,
]);
