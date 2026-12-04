import { cameraTopic } from './cameras.js';
import { geometryTopic } from './geometries.js';
import { transformsTopic } from './transforms.js';

export function createEducationCatalog(topics) {
  const registry = new Map();
  for (const topic of topics) {
    if (registry.has(topic.id)) throw new Error(`Tópico educacional duplicado: ${topic.id}`);
    registry.set(topic.id, topic);
  }
  return { resolve: (id) => registry.get(id) ?? null };
}

export const educationCatalog = createEducationCatalog([geometryTopic, transformsTopic, cameraTopic]);
