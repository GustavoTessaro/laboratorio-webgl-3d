import { t } from '../i18n/index.js';
import { DEFAULT_PHYSICS, PHYSICS_LIMITS } from '../graphics/gravity.js';
import { capture, importThree, localizedRows, official } from './example-values.js';

export const physicsTopic = {
  id: 'physics',
  read({ entity }) {
    return capture(entity?.physics ?? DEFAULT_PHYSICS, entity ? 'physics.sharedConfiguration' : 'appearance.lesson.reference');
  },
  present({ value, source }) {
    const { enabled, gravity, restitution, floor } = value;
    return {
      title: t('physics.title'), source: t(source),
      details: [...['acceleration', 'euler', 'collision', 'pose'].map(key => t(`physics.lesson.${key}`)),
        t('physics.sharedConfiguration')],
      values: localizedRows(value, key => t(`physics.${key}`), { gravity: 'm/s²' }),
      notes: t('physics.lesson.notes'),
      code: [
        importThree,
        'const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());',
        'const base = new THREE.Vector3(0, 4, 0);',
        'mesh.position.copy(base);',
        `const enabled = ${enabled}, gravity = ${gravity}, restitution = ${restitution}, floor = ${floor};`,
        `const step = 1 / ${Math.round(1 / PHYSICS_LIMITS.step)};`,
        'let velocity = 0, offset = 0;',
        'function simulateStep() {',
        '  if (!enabled) return;',
        '  velocity -= gravity * step;',
        '  offset += velocity * step;',
        '  if (floor && base.y + offset < 0.5) {',
        '    offset = 0.5 - base.y;',
        '    velocity = Math.max(0, -velocity * restitution);',
        '  }',
        '  mesh.position.copy(base);',
        '  mesh.position.y += offset;',
        '}',
        'let accumulator = 0;',
        'function advance(delta) {',
        `  if (!Number.isFinite(delta) || delta < 0 || delta >= ${PHYSICS_LIMITS.suspension}) {`,
        '    accumulator = 0;',
        '    return;',
        '  }',
        `  accumulator = Math.min(accumulator + delta, ${PHYSICS_LIMITS.substeps} * step);`,
        '  while (accumulator >= step) {',
        '    simulateStep();',
        '    accumulator -= step;',
        '  }',
        '}',
      ].join('\n'),
      links: [official('Vector3'), official('Box3')],
    };
  },
};
