import { GraphicValidationError } from '../i18n/validation.js';
import { MAX_ENTITIES, requireEntityCapacity } from './entity-capacity.js';
import * as THREE from 'three';
import {
  BOUNDS_EPSILON, WORKSPACE_HEIGHT, WORKSPACE_LIMIT, WORKSPACE_SIZE,
} from './scene-assets.js';
import {
  createMaterialController, createTexturePool, normalizeMaterialSettings, sameMaterialSettings, SOLID_MATERIAL,
} from './object-materials.js';
import { createGeometry, describeGeometry, geometries, sameGeometryParameters } from './geometries.js';
import { normalizeTrajectory, sameTrajectory, trajectoryFits } from './trajectory-settings.js';
import { advanceTrajectory, createTrajectoryMotion, createTrajectoryPose } from './trajectory-motion.js';
import { materialHalfSize, shaderDisplacement } from './shader-settings.js';
import { isCatalogModel, modelCatalog, modelLimits, PRIVATE_MODEL, validateModelBudget } from './model-settings.js';
import { createModelAppearance } from './model-appearance.js';
import { advanceGravity, createPhysicsState, DEFAULT_PHYSICS, normalizePhysics, resetPhysicsState } from './gravity.js';
import { readLocalBounds } from './visual-bounds.js';
import { readExtendedEntity, sameModelAppearance, samePhysics } from './extended-entity-settings.js';

const INITIAL_ROTATION_SPEED = 45;
const INITIAL_ROTATION_AXIS = 'y';
const MIN_OBJECT_SCALE = 0.2;
const MAX_OBJECT_SCALE = 3;
const spawnCoordinates = [-3.5, -1.75, 0, 1.75, 3.5]
  .flatMap((z) => [-3.5, -1.75, 0, 1.75, 3.5].map((x) => ({ x, z })))
  .filter(({ x, z }) => x !== 0 || z !== 0);

export function createEntityRegistry(scene, texturePool = createTexturePool(), failedShaders, models, compileModelShader) {
  const entities = new Map();
  const parkedModels = new Map();
  const nameCounters = new Map();
  const entityBounds = new THREE.Box3();
  const entitySize = new THREE.Vector3();
  const positionCorrection = new THREE.Vector3();
  const minimumScale = new THREE.Vector3(
    MIN_OBJECT_SCALE,
    MIN_OBJECT_SCALE,
    MIN_OBJECT_SCALE,
  );
  const previousScale = new THREE.Vector3();
  const candidateScale = new THREE.Vector3();
  const interpolatedScale = new THREE.Vector3();
  const baseMatrix = new THREE.Matrix4();
  const baseQuaternion = new THREE.Quaternion();
  const trajectoryExtents = new THREE.Vector3();
  const scaledHalfSize = new THREE.Vector3();
  const deformedHalfSize = new THREE.Vector3();
  const workspace = new THREE.Box3(new THREE.Vector3(-WORKSPACE_LIMIT, 0, -WORKSPACE_LIMIT),
    new THREE.Vector3(WORKSPACE_LIMIT, WORKSPACE_HEIGHT, WORKSPACE_LIMIT)).expandByScalar(BOUNDS_EPSILON);
  const applyTrajectoryPose = createTrajectoryPose();
  const validTransforms = new Map();
  const contactBounds = new WeakMap();
  let selectedEntityId = null;
  let nextSpawnIndex = 0;
  let onSelectionChange = () => {};
  let onEntityCreated = () => {};
  let onEntityDeleted = () => {};
  let onEntityChanged = () => {};
  let copiedProperties = null;
  let privateVisible = true;

  function serializeEntity(entity, transform = validTransforms.get(entity.id)) {
    return {
      id: entity.id,
      name: entity.name,
      type: entity.type,
      geometryParameters: entity.geometrySpec.overrides ? { ...entity.geometrySpec.overrides } : null,
      color: entity.color,
      materialMode: entity.materialMode,
      materialSettings: sameMaterialSettings(entity.materialSettings, null) ? null : { ...entity.materialSettings },
      position: { x: transform.position.x, y: transform.position.y, z: transform.position.z },
      rotation: { x: transform.rotation.x, y: transform.rotation.y, z: transform.rotation.z },
      scale: { x: transform.scale.x, y: transform.scale.y, z: transform.scale.z },
      animation: { ...entity.animation },
      trajectory: entity.trajectory,
      ...(entity.privateModel ? {} : {
        modelAppearance: entity.modelAppearance?.settings ?? null,
        physics: entity.physics === DEFAULT_PHYSICS ? null : entity.physics,
      }),
      lastEditor: entity.lastEditor ?? null,
    };
  }

  function measureBounds(halfSize, matrix) {
    // The server validates the transformed box built from these same half sizes.
    entityBounds.min.copy(halfSize).negate();
    entityBounds.max.copy(halfSize);
    entityBounds.applyMatrix4(matrix);
  }

  function restoreBase(entity) {
    const base = validTransforms.get(entity.id);
    if (!base) return;
    entity.mesh.position.copy(base.position);
    entity.mesh.rotation.copy(base.rotation);
    entity.mesh.scale.copy(base.scale);
  }

  function fitsTrajectory(settings, pose, halfSize, animation, position = pose.position) {
    if (!settings?.enabled) return true;
    scaledHalfSize.copy(halfSize).multiply(pose.scale);
    const radius = animation.enabled || settings.orient ? scaledHalfSize.length() : null;
    baseMatrix.compose(position, baseQuaternion.setFromEuler(pose.rotation), pose.scale);
    measureBounds(halfSize, baseMatrix);
    entityBounds.getSize(trajectoryExtents).multiplyScalar(0.5);
    return trajectoryFits(settings, position, trajectoryExtents, radius);
  }

  function requireTrajectoryFit(settings, pose, halfSize, animation, position) {
    if (!fitsTrajectory(settings, pose, halfSize, animation, position)) {
      throw new GraphicValidationError('validation.pathBounds', 'A trajetória completa, incluindo as dimensões do objeto, ultrapassa os limites da cena.');
    }
  }

  function effectiveSettings(entity) {
    return shaderDisplacement(entity.previewMaterialSettings) > shaderDisplacement(entity.materialSettings)
      ? entity.previewMaterialSettings : entity.materialSettings;
  }

  function halfSizeFor(entity, spec = entity.geometrySpec) {
    return materialHalfSize(spec.halfSize, effectiveSettings(entity), deformedHalfSize);
  }

  function baseEnvelopeFits(halfSize, pose, animation) {
    if (animation.enabled) {
      const radius = scaledHalfSize.copy(halfSize).multiply(pose.scale).length();
      entityBounds.min.copy(pose.position).addScalar(-radius);
      entityBounds.max.copy(pose.position).addScalar(radius);
    } else {
      baseMatrix.compose(pose.position, baseQuaternion.setFromEuler(pose.rotation), pose.scale);
      measureBounds(halfSize, baseMatrix);
    }
    return workspace.containsBox(entityBounds);
  }

  function ensureShaderFit(entity, settings) {
    if (!shaderDisplacement(settings)) return;
    const base = validTransforms.get(entity.id);
    for (const spec of [entity.geometrySpec, entity.geometryPreview?.spec]) {
      if (!spec) continue;
      const halfSize = materialHalfSize(spec.halfSize, settings, deformedHalfSize);
      if (!baseEnvelopeFits(halfSize, base, entity.animation) ||
          !fitsTrajectory(entity.trajectory, base, halfSize, entity.animation) ||
          !fitsTrajectory(entity.trajectoryPreview?.settings, base, halfSize, entity.animation)) {
        throw Object.assign(new Error('A ondulação, incluindo toda a rotação ou trajetória, ultrapassa os limites da cena. Eleve o objeto ou reduza a amplitude ou a escala.'), {
          code: 'shaderWaveBounds',
        });
      }
    }
  }

  function setTrajectory(entity, input, preview = false, pointEdit = false, replacePhysics = false) {
    if (entity.editingTransform) return false;
    const settings = normalizeTrajectory(input);
    if (settings?.enabled && entity.physics?.enabled && (preview || !replacePhysics)) {
      throw new GraphicValidationError('physics.trajectory', 'Gravity and trajectory are mutually exclusive.');
    }
    const base = validTransforms.get(entity.id);
    requireTrajectoryFit(settings, base, halfSizeFor(entity), entity.animation);
    if (entity.geometryPreview) {
      requireTrajectoryFit(settings, base, halfSizeFor(entity, entity.geometryPreview.spec), entity.animation);
    }
    if (preview) {
      if (sameTrajectory(entity.trajectoryDraft, settings) && entity.trajectoryPreview !== undefined) return true;
      const previous = entity.trajectoryPreview ?? entity.trajectoryMotion;
      entity.trajectoryDraft = settings;
      const motion = settings?.enabled || (pointEdit && settings?.points) ? createTrajectoryMotion(settings) : null;
      if (pointEdit && motion && previous) {
        motion.elapsed = previous.elapsed;
        motion.paused = previous.paused;
      }
      entity.trajectoryPreview = settings?.enabled ? motion : null;
      entity.trajectoryPointMotion = pointEdit ? motion : null;
      entity.pointTrajectoryEdit = pointEdit;
      applyVisualPose(entity);
      return true;
    }
    cancelTrajectoryPreview(entity);
    if (sameTrajectory(settings, entity.trajectory)) return false;
    const before = serializeEntity(entity);
    if (settings?.enabled && replacePhysics) {
      entity.physics = DEFAULT_PHYSICS;
      entity.physicsState = null;
    }
    if (entity.trajectory?.enabled && !settings?.enabled) entity.rotationPhase = 0;
    entity.trajectory = settings;
    const previous = entity.trajectoryMotion;
    entity.trajectoryMotion = settings?.enabled ? createTrajectoryMotion(settings) : null;
    if (pointEdit && previous && entity.trajectoryMotion) {
      entity.trajectoryMotion.elapsed = previous.elapsed;
      entity.trajectoryMotion.paused = previous.paused;
    }
    applyVisualPose(entity);
    onEntityChanged(serializeEntity(entity), before);
    return true;
  }

  function cancelTrajectoryPreview(entity) {
    if (entity.trajectoryPreview === undefined) return;
    entity.trajectoryPreview = undefined;
    entity.trajectoryDraft = undefined;
    entity.pointTrajectoryEdit = false;
    entity.trajectoryPointMotion = null;
    if (!entity.editingTransform) applyVisualPose(entity);
  }

  function constrainEntity(entity, remember = true, halfSize = halfSizeFor(entity)) {
    const { mesh } = entity;
    mesh.updateWorldMatrix(true, false);
    measureBounds(halfSize, mesh.matrixWorld);
    if (!getPositionCorrection()) {
      restoreBase(entity);
      return false;
    }
    const displacement = shaderDisplacement(effectiveSettings(entity));
    if ((entity.trajectory?.enabled || displacement) && positionCorrection.lengthSq() > BOUNDS_EPSILON ** 2) {
      restoreBase(entity);
      return false;
    }
    mesh.position.add(positionCorrection);
    if (((displacement || entity.model) && !baseEnvelopeFits(halfSize, mesh, entity.animation)) ||
        !fitsTrajectory(entity.trajectory, mesh, halfSize, entity.animation)) {
      restoreBase(entity);
      return false;
    }
    if (remember) {
      const previous = validTransforms.get(entity.id);
      validTransforms.set(entity.id, {
        position: mesh.position.clone(),
        rotation: mesh.rotation.clone(),
        scale: mesh.scale.clone(),
      });
      if (previous && (!previous.position.equals(mesh.position) ||
          !previous.rotation.equals(mesh.rotation) || !previous.scale.equals(mesh.scale))) restartPhysics(entity);
      entity.rotationPhase = 0;
    }
    return true;
  }

  function getPositionCorrection() {
    if (entityBounds.isEmpty()) return;

    if (
      !Number.isFinite(entityBounds.min.x) ||
      !Number.isFinite(entityBounds.min.y) ||
      !Number.isFinite(entityBounds.min.z) ||
      !Number.isFinite(entityBounds.max.x) ||
      !Number.isFinite(entityBounds.max.y) ||
      !Number.isFinite(entityBounds.max.z)
    ) {
      return;
    }

    entityBounds.getSize(entitySize);
    if (
      entitySize.x > WORKSPACE_SIZE + BOUNDS_EPSILON ||
      entitySize.y > WORKSPACE_HEIGHT + BOUNDS_EPSILON ||
      entitySize.z > WORKSPACE_SIZE + BOUNDS_EPSILON
    ) {
      return false;
    }

    positionCorrection.set(0, 0, 0);

    if (entityBounds.min.x < -WORKSPACE_LIMIT) {
      positionCorrection.x = -WORKSPACE_LIMIT - entityBounds.min.x;
    } else if (entityBounds.max.x > WORKSPACE_LIMIT) {
      positionCorrection.x = WORKSPACE_LIMIT - entityBounds.max.x;
    }

    if (entityBounds.min.y < 0) {
      positionCorrection.y = -entityBounds.min.y;
    } else if (entityBounds.max.y > WORKSPACE_HEIGHT) {
      positionCorrection.y = WORKSPACE_HEIGHT - entityBounds.max.y;
    }

    if (entityBounds.min.z < -WORKSPACE_LIMIT) {
      positionCorrection.z = -WORKSPACE_LIMIT - entityBounds.min.z;
    } else if (entityBounds.max.z > WORKSPACE_LIMIT) {
      positionCorrection.z = WORKSPACE_LIMIT - entityBounds.max.z;
    }

    return true;
  }

  function scaleFitsWorkspace(entity) {
    entity.mesh.updateWorldMatrix(true, false);
    measureBounds(halfSizeFor(entity), entity.mesh.matrixWorld);
    if (entityBounds.isEmpty()) return false;
    entityBounds.getSize(entitySize);
    return (
      entitySize.x <= WORKSPACE_SIZE + BOUNDS_EPSILON &&
      entitySize.y <= WORKSPACE_HEIGHT + BOUNDS_EPSILON &&
      entitySize.z <= WORKSPACE_SIZE + BOUNDS_EPSILON
    );
  }

  function constrainEntityScale(entity, remember = true) {
    const { mesh } = entity;
    const stableScale = validTransforms.get(entity.id)?.scale ?? minimumScale;

    previousScale.copy(stableScale);
    candidateScale.set(
      Number.isFinite(mesh.scale.x)
        ? THREE.MathUtils.clamp(mesh.scale.x, MIN_OBJECT_SCALE, MAX_OBJECT_SCALE)
        : previousScale.x,
      Number.isFinite(mesh.scale.y)
        ? THREE.MathUtils.clamp(mesh.scale.y, MIN_OBJECT_SCALE, MAX_OBJECT_SCALE)
        : previousScale.y,
      Number.isFinite(mesh.scale.z)
        ? THREE.MathUtils.clamp(mesh.scale.z, MIN_OBJECT_SCALE, MAX_OBJECT_SCALE)
        : previousScale.z,
    );
    mesh.scale.copy(candidateScale);
    let baselineScale = previousScale;
    if (!scaleFitsWorkspace(entity)) {
      mesh.scale.copy(minimumScale);
      if (!scaleFitsWorkspace(entity)) {
        mesh.scale.copy(previousScale);
        constrainEntity(entity, remember);
        return false;
      }
      baselineScale = minimumScale;
    }
    previousScale.copy(baselineScale);
    mesh.scale.copy(candidateScale);

    if (!scaleFitsWorkspace(entity)) {
      let minimum = 0;
      let maximum = 1;
      for (let iteration = 0; iteration < 24; iteration += 1) {
        const factor = (minimum + maximum) / 2;
        interpolatedScale.lerpVectors(previousScale, candidateScale, factor);
        mesh.scale.copy(interpolatedScale);
        if (scaleFitsWorkspace(entity)) {
          minimum = factor;
        } else {
          maximum = factor;
        }
      }
      mesh.scale.copy(interpolatedScale.lerpVectors(previousScale, candidateScale, minimum));
    }

    if (!constrainEntity(entity, remember)) {
      if (entity.trajectory?.enabled || entity.model || shaderDisplacement(effectiveSettings(entity))) return false;
      mesh.scale.copy(previousScale);
      constrainEntity(entity, remember);
    }
    return true;
  }

  function setSelectionChangeHandler(handler) {
    onSelectionChange = handler;
    onSelectionChange(getSelectedEntity());
  }

  function nextEntityName(type) {
    const number = (nameCounters.get(type) ?? 0) + 1;
    nameCounters.set(type, number);
    return `${geometries[type].name} ${number}`;
  }

  let reservedCapacity = () => 0;
  const capacityUsed = () => entities.size + reservedCapacity();

  function createEntity(type = 'box', position = null) {
    return insertEntity(type, position, false);
  }

  function insertEntity(type, position, authoritative) {
    if (!authoritative) requireEntityCapacity(capacityUsed());
    const privateModel = type === PRIVATE_MODEL;
    const catalogModel = isCatalogModel(type);
    if (privateModel && !privateVisible) throw new Error('Arquivos particulares estão disponíveis somente no modo local.');
    const asset = privateModel ? position?.modelAsset : catalogModel ? models?.get(type) : null;
    const physics = normalizePhysics(position?.physics);
    const initialTrajectory = normalizeTrajectory(position?.trajectory);
    if (physics.enabled && initialTrajectory?.enabled) {
      throw new GraphicValidationError('physics.trajectory', 'Gravity and trajectory are mutually exclusive.');
    }
    if (physics.enabled) requirePhysicsMaterial(position?.materialSettings);
    if ((privateModel || catalogModel) && !asset) throw new Error('O modelo 3D ainda não está disponível.');
    if (asset) {
      validateModelBudget([...modelBudgets(), asset.info]);
    }
    const geometrySpec = asset ? { halfSize: catalogModel ? new THREE.Vector3(...modelCatalog[type].halfSize)
      : asset.halfSize, overrides: null } : describeGeometry(type, position?.geometryParameters);

    const useSpawn = position?.x === undefined;
    const spawn = useSpawn ? spawnCoordinates[nextSpawnIndex % spawnCoordinates.length] : position;
    if (useSpawn) nextSpawnIndex += 1;
    const id = position?.id ?? crypto.randomUUID();
    if (entities.has(id)) throw new Error(`Já existe um objeto com o identificador ${id}.`);
    const mesh = asset ? asset.instantiate() : new THREE.Mesh(createGeometry(geometrySpec), null);
    mesh.position.set(spawn.x, spawn.y ?? geometrySpec.halfSize.y, spawn.z);
    const requestedScale = position?.scale?.clone() ?? mesh.scale.clone();
    if (position?.rotation) mesh.rotation.copy(position.rotation);
    mesh.scale.copy(minimumScale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const entity = {
      id,
      name: position?.name ?? asset?.name ?? nextEntityName(type),
      type,
      geometrySpec,
      mesh,
      model: asset,
      privateModel,
      color: position?.color ?? SOLID_MATERIAL.color,
      materialMode: position?.materialMode ?? 'solid',
      rotationPhase: 0,
      trajectory: null,
      animation: position?.animation ? { ...position.animation } : {
        enabled: false,
        axis: INITIAL_ROTATION_AXIS,
        speed: INITIAL_ROTATION_SPEED,
      },
      lastEditor: position?.lastEditor ?? null,
    };
    if (asset) {
      entity.materialSettings = null;
      entity.checkAppearancePixels = pixels => checkModelPixels(entity, pixels);
      entity.modelAppearance = createModelAppearance(mesh, { pool: texturePool, compile: compileModelShader,
        checkPixels: pixels => entity.checkAppearancePixels(pixels),
      });
      try {
        if (position?.modelAppearance) {
          const pending = entity.modelAppearance.apply(position.modelAppearance,
            position.modelTexture ?? texturePool.peek?.(position.modelAppearance.material?.textureId));
          if (pending instanceof Promise) {
            pending.catch(() => {});
            throw new GraphicValidationError('modelAppearance.textureFailed', 'Model texture must be prepared before insertion.');
          }
        }
      } catch (error) { releaseMesh(entity); throw error; }
    }
    else {
      entity.materialController = createMaterialController(mesh, texturePool, failedShaders);
      try { applyAppearance(entity, entity.color, entity.materialMode, position?.materialSettings); }
      catch (error) { releaseMesh(entity); throw error; }
    }

    entities.set(id, entity);
    entity.physics = physics;
    entity.physicsState = physics.enabled ? createPhysicsState() : null;
    mesh.userData.entityId = id;
    scene.add(mesh);
    constrainEntity(entity);
    mesh.scale.copy(requestedScale);
    constrainEntityScale(entity);
    entity.trajectory = initialTrajectory;
    entity.trajectoryMotion = entity.trajectory?.enabled ? createTrajectoryMotion(entity.trajectory) : null;
    applyVisualPose(entity);
    selectedEntityId = id;
    onSelectionChange(entity);
    if (!entity.privateModel) onEntityCreated(serializeEntity(entity));
    return entity;
  }

  function getDuplicatePosition(entity) {
    const base = validTransforms.get(entity.id);
    baseMatrix.compose(base.position, baseQuaternion.setFromEuler(base.rotation), base.scale);
    const halfSize = halfSizeFor(entity);
    measureBounds(halfSize, baseMatrix);
    if (
      entityBounds.isEmpty() ||
      !Number.isFinite(entityBounds.min.x) ||
      !Number.isFinite(entityBounds.min.y) ||
      !Number.isFinite(entityBounds.min.z) ||
      !Number.isFinite(entityBounds.max.x) ||
      !Number.isFinite(entityBounds.max.y) ||
      !Number.isFinite(entityBounds.max.z) ||
      entityBounds.min.y < -BOUNDS_EPSILON
    ) {
      return null;
    }

    const offsets = [
      [1.5, 0],
      [-1.5, 0],
      [0, 1.5],
      [0, -1.5],
      [0, 0],
    ];
    const originalBounds = entityBounds.clone();
    for (const [offsetX, offsetZ] of offsets) {
      if (
        originalBounds.min.x + offsetX >= -WORKSPACE_LIMIT &&
        originalBounds.max.x + offsetX <= WORKSPACE_LIMIT &&
        originalBounds.min.z + offsetZ >= -WORKSPACE_LIMIT &&
        originalBounds.max.z + offsetZ <= WORKSPACE_LIMIT
      ) {
        const position = {
          x: base.position.x + offsetX,
          y: base.position.y,
          z: base.position.z + offsetZ,
        };
        const candidate = { ...base, position: new THREE.Vector3(position.x, position.y, position.z) };
        if ((!(entity.model || shaderDisplacement(entity.materialSettings)) || baseEnvelopeFits(halfSize, candidate, entity.animation)) &&
            fitsTrajectory(entity.trajectory, candidate, halfSize, entity.animation)) return position;
      }
    }
    return null;
  }

  function duplicateEntity(id) {
    const source = getEntity(id);
    if (!source) return null;
    requireEntityCapacity(capacityUsed());
    const position = getDuplicatePosition(source);
    if (!position) return null;
    const base = validTransforms.get(id);

    return createEntity(source.type, {
      ...position,
      scale: base.scale,
      rotation: base.rotation,
      geometryParameters: source.geometrySpec.overrides,
      color: source.color,
      materialMode: source.materialMode,
      materialSettings: source.materialSettings,
      animation: { ...source.animation },
      trajectory: source.trajectory,
      modelAsset: source.model,
      modelAppearance: source.modelAppearance?.settings,
      modelTexture: source.modelAppearance?.texture,
      physics: source.physics,
    });
  }

  function copyEntityProperties(id) {
    const entity = getEntity(id);
    if (!entity) return false;
    if (entity.model) {
      if (!canEditModelAppearance(id) || !entity.modelAppearance.compatible()) return false;
      copiedProperties = { modelAppearance: entity.modelAppearance.settings, physics: entity.physics };
      return true;
    }

    copiedProperties = {
      color: entity.color,
      materialMode: entity.materialMode,
      materialSettings: { ...entity.materialSettings },
      scale: validTransforms.get(id).scale.clone(),
      animation: { ...entity.animation },
      trajectory: entity.trajectory,
      physics: entity.physics,
    };
    return true;
  }

  function applyCopiedProperties(id) {
    const entity = getEntity(id);
    if (!canApplyCopiedProperties(id)) return false;
    const copiedPhysics = copiedProperties.physics;
    if (copiedPhysics.enabled && physicsFrozen(entity)) return false;
    if (entity.model) {
      if (copiedPhysics.enabled && entity.trajectory?.enabled) {
        throw new GraphicValidationError('physics.trajectory', 'Gravity and trajectory are mutually exclusive.');
      }
      const originalPhysics = entity.physics;
      const originalTrajectory = entity.trajectory;
      const current = () => canEditModelAppearance(id) && getEntity(id) === entity && !physicsFrozen(entity) &&
        entity.physics === originalPhysics && entity.trajectory === originalTrajectory;
      if (!current()) return false;
      const finish = applied => {
        if (applied && current()) {
          const before = { ...serializeEntity(entity), modelAppearance: originalAppearance };
          commitPhysics(entity, copiedPhysics);
          applyVisualPose(entity);
          onEntityChanged(serializeEntity(entity), before);
        }
        return applied;
      };
      const originalAppearance = entity.modelAppearance.settings;
      const result = entity.modelAppearance.apply(copiedProperties.modelAppearance, undefined, current) ?? true;
      return result instanceof Promise ? result.then(finish) : finish(result);
    }
    const before = serializeEntity(entity);

    const base = validTransforms.get(id);
    const copiedWave = shaderDisplacement(copiedProperties.materialSettings);
    if ((entity.physics.enabled || copiedPhysics.enabled) && copiedProperties.trajectory?.enabled) {
      throw new GraphicValidationError('physics.trajectory', 'Gravity and trajectory are mutually exclusive.');
    }
    if (copiedPhysics.enabled) {
      requirePhysicsMaterial(copiedProperties.materialSettings);
    }
    if (copiedProperties.trajectory?.enabled || copiedWave) {
      const candidate = { ...base, scale: copiedProperties.scale };
      const halfSize = materialHalfSize(entity.geometrySpec.halfSize, copiedProperties.materialSettings, deformedHalfSize);
      baseMatrix.compose(base.position, baseQuaternion.setFromEuler(base.rotation), candidate.scale);
      measureBounds(halfSize, baseMatrix);
      if (!getPositionCorrection() || positionCorrection.lengthSq() > BOUNDS_EPSILON ** 2 ||
          (copiedWave && !baseEnvelopeFits(halfSize, candidate, copiedProperties.animation)) ||
          !fitsTrajectory(copiedProperties.trajectory, candidate, halfSize, copiedProperties.animation)) return false;
    }
    cancelTrajectoryPreview(entity);
    cancelGeometryPreview(entity);
    restoreBase(entity);
    applyAppearance(entity, copiedProperties.color, copiedProperties.materialMode, copiedProperties.materialSettings);
    entity.mesh.scale.set(
      copiedProperties.scale.x,
      copiedProperties.scale.y,
      copiedProperties.scale.z,
    );
    entity.animation = { ...copiedProperties.animation };
    entity.trajectory = copiedProperties.trajectory;
    entity.trajectoryMotion = entity.trajectory?.enabled ? createTrajectoryMotion(entity.trajectory) : null;
    commitPhysics(entity, copiedPhysics);
    constrainEntityScale(entity);
    applyVisualPose(entity);
    onSelectionChange(entity);
    onEntityChanged(serializeEntity(entity), before);
    return true;
  }

  function hasCopiedProperties() {
    return copiedProperties !== null;
  }

  function getEntity(id) {
    return entities.get(id) ?? null;
  }

  function getEntities() {
    return Array.from(entities.values());
  }

  function getSelectedEntity() {
    return getEntity(selectedEntityId);
  }

  function selectEntity(id) {
    if (!entities.has(id)) {
      throw new Error(`Objeto desconhecido: ${id}`);
    }
    selectedEntityId = id;
    const entity = entities.get(id);
    onSelectionChange(entity);
    return entity;
  }

  function getSelectedEntityOrThrow() {
    const entity = getSelectedEntity();
    if (!entity) {
      throw new Error('Não há objeto selecionado.');
    }
    return entity;
  }

  function setModelAppearance(id, settings) {
    const entity = getEntity(id);
    if (!canEditModelAppearance(id) || !entity?.modelAppearance) return false;
    const beforeAppearance = entity.modelAppearance.settings;
    const individual = privateVisible;
    const current = () => getEntity(id) === entity && canEditModelAppearance(id) &&
      individual === privateVisible && sameModelAppearance(entity.modelAppearance.settings, beforeAppearance);
    const finish = applied => {
      if (applied && getEntity(id) === entity && !sameModelAppearance(beforeAppearance, entity.modelAppearance.settings)) {
        const snapshot = serializeEntity(entity);
        onEntityChanged(snapshot, { ...snapshot, modelAppearance: beforeAppearance });
      }
      return applied;
    };
    const result = entity.modelAppearance.apply(settings, undefined, current) ?? true;
    return result instanceof Promise ? result.then(finish) : finish(result);
  }

  function canEditModelAppearance(id) {
    return privateVisible || Boolean(id && getEntity(id) && !getEntity(id).privateModel);
  }

  function canApplyCopiedProperties(id) {
    const entity = getEntity(id);
    if (!entity || !copiedProperties) return false;
    const fromModel = Object.hasOwn(copiedProperties, 'modelAppearance');
    return entity.model ? fromModel && canEditModelAppearance(id) && entity.modelAppearance.compatible() : !fromModel;
  }

  function releaseMesh(entity) {
    const { mesh, materialController, model, modelAppearance } = entity;
    contactBounds.delete(entity);
    entity.physicsState = null;
    scene.remove(mesh);
    if (model) {
      modelAppearance?.restore();
      model.release();
    }
    else {
      mesh.geometry.dispose();
      materialController.dispose();
    }
  }

  function removeEntity(id) {
    const entity = entities.get(id);
    if (!entity) return false;

    cancelGeometryPreview(entity);
    releaseMesh(entity);
    entities.delete(id);
    validTransforms.delete(id);
    if (!entity.privateModel) onEntityDeleted(id);

    if (selectedEntityId === id) {
      selectedEntityId = null;
      onSelectionChange(getSelectedEntity());
    }
    return true;
  }

  function cancelGeometryPreview(entity) {
    const preview = entity.geometryPreview;
    if (!preview) return;
    entity.mesh.geometry.dispose();
    entity.mesh.geometry = preview.original;
    entity.geometryPreview = null;
    applyVisualPose(entity);
  }

  function setGeometry(entity, type, parameters, previewOnly = false, pointEdit = false) {
    if (entity.model) return false;
    if (entity.editingTransform) throw new GraphicValidationError('validation.finishTransform', 'Conclua a transformação antes de editar a geometria.');
    const spec = describeGeometry(type, parameters);
    const committed = entity.geometrySpec;
    if (committed.type === type && sameGeometryParameters(committed.overrides, spec.overrides)) {
      cancelGeometryPreview(entity);
      return false;
    }

    const base = validTransforms.get(entity.id);
    baseMatrix.compose(base.position, baseQuaternion.setFromEuler(base.rotation), base.scale);
    const halfSize = halfSizeFor(entity, spec);
    measureBounds(halfSize, baseMatrix);
    if (!getPositionCorrection()) {
      throw new GraphicValidationError('validation.sceneBounds', 'A geometria não cabe na cena com a escala e a rotação atuais.');
    }
    const wave = shaderDisplacement(effectiveSettings(entity));
    const activeTrajectory = entity.trajectory?.enabled || entity.trajectoryPreview?.settings.enabled || wave;
    if ((activeTrajectory || pointEdit) && positionCorrection.lengthSq() > BOUNDS_EPSILON ** 2) {
      throw new GraphicValidationError('validation.pathBounds', 'A geometria ultrapassaria os limites da cena na posição base da trajetória.');
    }
    const correctedPosition = previewOnly || activeTrajectory ? base.position : base.position.clone().add(positionCorrection);
    if (wave && !baseEnvelopeFits(halfSize, base, entity.animation)) throw new GraphicValidationError('validation.sceneBounds', 'A geometria ondulada ultrapassa os limites da cena.');
    requireTrajectoryFit(entity.trajectory, base, halfSize, entity.animation, correctedPosition);
    if (entity.trajectoryPreview?.settings) {
      requireTrajectoryFit(entity.trajectoryPreview.settings, base, halfSize, entity.animation, correctedPosition);
    }

    const preview = entity.geometryPreview;
    const matchesPreview = preview?.spec.type === type &&
      sameGeometryParameters(preview.spec.overrides, spec.overrides);
    if (!matchesPreview) {
      const geometry = createGeometry(spec);
      const original = preview?.original ?? entity.mesh.geometry;
      if (preview) entity.mesh.geometry.dispose();
      entity.mesh.geometry = geometry;
      entity.geometryPreview = { original, spec, pointEdit };
    }
    if (previewOnly) {
      applyVisualPose(entity);
      return true;
    }
    const before = serializeEntity(entity);
    entity.geometryPreview.original.dispose();
    entity.geometryPreview = null;
    if (entity.type !== type) entity.name = nextEntityName(type);
    entity.type = type;
    entity.geometrySpec = spec;
    base.position.copy(correctedPosition);
    restartPhysics(entity);
    applyVisualPose(entity);
    if (entity.id === selectedEntityId) onSelectionChange(entity);
    onEntityChanged(serializeEntity(entity), before);
    return true;
  }

  function replaceGeometry(entity, type) {
    if (type !== entity.type) return setGeometry(entity, type, null);
    return false;
  }

  function restartPhysics(entity) {
    const state = entity.physicsState;
    if (!state) return;
    const playing = state.status === 'running' || state.status === 'resting';
    resetPhysicsState(state, playing ? 'running' : 'ready');
  }

  function requirePhysicsMaterial(settings) {
    if (settings?.kind === 'shader' && settings.shader?.id === 'wave') {
      throw new GraphicValidationError('physics.wave', 'Gravity is unavailable with vertex deformation.');
    }
  }

  function setPhysics(id, input, { replaceTrajectory = false } = {}) {
    const entity = getEntity(id);
    if (!entity || !canEditModelAppearance(id) || physicsFrozen(entity)) return false;
    const settings = normalizePhysics(input);
    if (settings.enabled) {
      requirePhysicsMaterial(entity.materialSettings);
      if (entity.trajectory?.enabled && !replaceTrajectory) {
        throw new GraphicValidationError('physics.trajectory', 'Gravity and trajectory are mutually exclusive.');
      }
    }
    if (Object.keys(settings).every(key => settings[key] === entity.physics[key])) return false;
    const before = serializeEntity(entity);
    if (settings.enabled && entity.trajectory?.enabled) {
      entity.trajectory = Object.freeze({ ...entity.trajectory, enabled: false });
      entity.trajectoryMotion = null;
      entity.rotationPhase = 0;
    }
    commitPhysics(entity, settings);
    applyVisualPose(entity);
    onEntityChanged(serializeEntity(entity), before);
    return true;
  }

  function commitPhysics(entity, settings) {
    entity.physics = settings;
    entity.physicsState = settings.enabled ? createPhysicsState() : null;
  }

  function physicsCommand(id, command) {
    const entity = getEntity(id);
    const state = entity?.physicsState;
    if (!state || physicsFrozen(entity)) return false;
    if (command === 'reset') resetPhysicsState(state);
    else if (command === 'pause' && ['running', 'resting'].includes(state.status)) state.status = 'paused';
    else if (command === 'play' && ['ready', 'paused'].includes(state.status)) state.status = 'running';
    else return false;
    state.accumulator = 0;
    applyVisualPose(entity);
    return true;
  }

  function physicsFrozen(entity) {
    return entity.editingTransform || entity.remoteTransformPreview || entity.geometryPreview ||
      entity.trajectoryPreview !== undefined || entity.previewMaterialSettings || entity.previewRotationSpeed !== undefined;
  }

  function lowerContact(entity) {
    const box = readLocalBounds(entity);
    const { mesh } = entity;
    let cached = contactBounds.get(entity);
    if (!cached) {
      cached = { rotation: new THREE.Quaternion(), scale: new THREE.Vector3() };
      contactBounds.set(entity, cached);
    }
    if (cached.box !== box || !cached.rotation.equals(mesh.quaternion) || !cached.scale.equals(mesh.scale)) {
      mesh.updateMatrix();
      const row = mesh.matrix.elements;
      cached.lower = row[1] * (row[1] < 0 ? box.max.x : box.min.x) +
        row[5] * (row[5] < 0 ? box.max.y : box.min.y) + row[9] * (row[9] < 0 ? box.max.z : box.min.z);
      cached.rotation.copy(mesh.quaternion);
      cached.scale.copy(mesh.scale);
      cached.box = box;
    }
    return cached.lower;
  }

  function setBaseComponent(id, group, axis, value) {
    const entity = getEntity(id);
    if (!privateVisible || !entity || physicsFrozen(entity) || !Number.isFinite(value) ||
        !['position', 'rotation', 'scale'].includes(group) || !['x', 'y', 'z'].includes(axis)) return false;
    const before = serializeEntity(entity);
    restoreBase(entity);
    if (entity.mesh[group][axis] === value) {
      applyVisualPose(entity);
      return false;
    }
    entity.mesh[group][axis] = value;
    const valid = group === 'scale' ? constrainEntityScale(entity) : constrainEntity(entity);
    applyVisualPose(entity);
    if (!valid) throw new GraphicValidationError('validation.sceneBounds', 'Transform outside scene bounds.');
    onEntityChanged(serializeEntity(entity), before);
    return true;
  }

  function applyVisualPose(entity, physicalDelta = 0) {
    const halfSize = halfSizeFor(entity, entity.geometryPreview?.spec ?? entity.geometrySpec);
    if (entity.remoteTransformPreview) applyRemoteTransform(entity);
    else restoreBase(entity);
    const motion = entity.trajectoryPreview === undefined ? entity.trajectoryMotion : entity.trajectoryPreview;
    if (motion) {
      applyTrajectoryPose(entity, motion);
      return;
    }
    if (entity.animation.enabled) {
      entity.mesh.rotation[entity.animation.axis] += entity.rotationPhase;
    }
    if (!constrainEntity(entity, false, halfSize) && entity.geometryPreview) {
      // The authored pose fits even if the current animated angle does not.
      constrainEntity(entity, false, halfSize);
    }
    const state = entity.physicsState;
    if (!state || entity.remoteTransformPreview) return 0;
    const baseY = validTransforms.get(entity.id).position.y;
    let steps = 0;
    if (!physicsFrozen(entity) && physicalDelta > 0) {
      steps = advanceGravity(entity.physics, state, physicalDelta, baseY, entity.physics.floor ? lowerContact(entity) : 0);
    }
    if (state.status !== 'ready') entity.mesh.position.y = baseY + state.offset;
    return steps;
  }

  function applyRemoteTransform(entity) {
    const { position, rotation, scale } = entity.remoteTransformPreview;
    entity.mesh.position.set(position.x, position.y, position.z);
    entity.mesh.rotation.set(rotation.x, rotation.y, rotation.z);
    entity.mesh.scale.set(scale.x, scale.y, scale.z);
  }

  function updateAnimations(delta, physicalDelta = delta) {
    let steps = 0;
    for (const entity of entities.values()) {
      entity.materialController?.updateTime(delta);
      entity.modelAppearance?.updateTime(delta);
      if (entity.editingTransform) continue;
      const motion = entity.trajectoryPreview === undefined ? entity.trajectoryMotion : entity.trajectoryPreview;
      if (!entity.animation.enabled && !motion && entity.physicsState?.status !== 'running') continue;
      if (entity.animation.enabled) {
        const speed = entity.previewRotationSpeed ?? entity.animation.speed;
        entity.rotationPhase = (entity.rotationPhase + THREE.MathUtils.degToRad(speed) * delta) % (2 * Math.PI);
      }
      advanceTrajectory(motion, delta);
      steps += applyVisualPose(entity, physicalDelta) ?? 0;
    }
    return steps;
  }

  function applyAppearance(entity, color, materialMode, input) {
    const settings = normalizeMaterialSettings(input);
    entity.materialController.apply(color, materialMode, settings);
    entity.previewMaterialSettings = null;
    const changed = color !== entity.color || materialMode !== entity.materialMode ||
      !sameMaterialSettings(settings, entity.materialSettings);
    entity.color = color;
    entity.materialMode = materialMode;
    entity.materialSettings = settings;
    return changed;
  }

  function setAppearance(entity, color, materialMode = entity.materialMode, settings = entity.materialSettings) {
    if (entity.model) return false;
    if (entity.physics?.enabled) requirePhysicsMaterial(settings);
    ensureShaderFit(entity, normalizeMaterialSettings(settings));
    const before = serializeEntity(entity);
    if (!applyAppearance(entity, color, materialMode, settings)) return false;
    onEntityChanged(serializeEntity(entity), before);
    return true;
  }

  function setMaterialSettings(entity, settings, preview = false) {
    if (entity.model) return;
    if (preview) {
      const next = normalizeMaterialSettings(settings);
      if (entity.physics?.enabled) requirePhysicsMaterial(next);
      ensureShaderFit(entity, next);
      entity.materialController.apply(entity.color, entity.materialMode, next);
      entity.previewMaterialSettings = sameMaterialSettings(next, entity.materialSettings) ? null : next;
    } else {
      setAppearance(entity, entity.color, entity.materialMode, settings);
    }
  }

  function cancelMaterialPreview(entity) {
    if (!entity.previewMaterialSettings) return;
    entity.previewMaterialSettings = null;
    entity.materialController.apply(entity.color, entity.materialMode, entity.materialSettings);
  }

  function setAnimation(entity, changes) {
    const animation = { ...entity.animation, ...changes };
    if (Object.keys(changes).every((key) => animation[key] === entity.animation[key])) return;
    const before = serializeEntity(entity);
    const base = validTransforms.get(entity.id);
    if ((entity.model || shaderDisplacement(effectiveSettings(entity))) &&
        (!baseEnvelopeFits(halfSizeFor(entity), base, animation) ||
        !baseEnvelopeFits(halfSizeFor(entity, entity.geometryPreview?.spec ?? entity.geometrySpec), base, animation))) {
      throw new GraphicValidationError('validation.rotationBounds', 'A rotação completa ultrapassa os limites da cena. Eleve o objeto ou reduza a escala.');
    }
    requireTrajectoryFit(entity.trajectory, base, halfSizeFor(entity), animation);
    if (entity.geometryPreview) {
      requireTrajectoryFit(entity.trajectory, base, halfSizeFor(entity, entity.geometryPreview.spec), animation);
    }
    requireTrajectoryFit(entity.trajectoryPreview?.settings, validTransforms.get(entity.id),
      halfSizeFor(entity, entity.geometryPreview?.spec ?? entity.geometrySpec), animation);
    if (animation.enabled !== entity.animation.enabled || animation.axis !== entity.animation.axis) {
      entity.rotationPhase = 0;
      restoreBase(entity);
    }
    entity.animation = animation;
    applyVisualPose(entity);
    onEntityChanged(serializeEntity(entity), before);
  }

  function setMutationHandlers(handlers = {}) {
    onEntityCreated = handlers.onCreated ?? (() => {});
    onEntityDeleted = handlers.onDeleted ?? (() => {});
    onEntityChanged = (snapshot, before) => {
      if (snapshot.type !== PRIVATE_MODEL) handlers.onChanged?.(snapshot, before);
    };
  }

  function clearEntities() {
    for (const entity of entities.values()) {
      cancelGeometryPreview(entity);
      releaseMesh(entity);
      validTransforms.delete(entity.id);
    }
    entities.clear();
    selectedEntityId = null;
  }

  function replaceEntities(snapshots) {
    clearEntities();
    for (const snapshot of snapshots) {
      insertEntity(snapshot.type, {
        id: snapshot.id,
        name: snapshot.name,
        x: snapshot.position.x,
        y: snapshot.position.y,
        z: snapshot.position.z,
        scale: new THREE.Vector3(snapshot.scale.x, snapshot.scale.y, snapshot.scale.z),
        rotation: new THREE.Euler(snapshot.rotation.x, snapshot.rotation.y, snapshot.rotation.z),
        color: snapshot.color,
        materialMode: snapshot.materialMode,
        materialSettings: snapshot.materialSettings,
        animation: snapshot.animation,
        trajectory: snapshot.trajectory,
        geometryParameters: snapshot.geometryParameters,
        ...readExtendedEntity(snapshot),
      }, true);
      const entity = getEntity(snapshot.id);
      entity.lastEditor = snapshot.lastEditor ?? null;
    }
    selectedEntityId = entities.keys().next().value ?? null;
    onSelectionChange(getSelectedEntity());
  }

  function applyEntitySnapshot(snapshot) {
    let entity = getEntity(snapshot.id);
    if (!entity) {
      insertEntity(snapshot.type, {
        id: snapshot.id,
        name: snapshot.name,
        x: snapshot.position.x,
        y: snapshot.position.y,
        z: snapshot.position.z,
        scale: new THREE.Vector3(snapshot.scale.x, snapshot.scale.y, snapshot.scale.z),
        rotation: new THREE.Euler(snapshot.rotation.x, snapshot.rotation.y, snapshot.rotation.z),
        color: snapshot.color,
        materialMode: snapshot.materialMode,
        materialSettings: snapshot.materialSettings,
        animation: snapshot.animation,
        trajectory: snapshot.trajectory,
        geometryParameters: snapshot.geometryParameters,
        ...readExtendedEntity(snapshot),
        lastEditor: snapshot.lastEditor,
      }, true);
      entity = getEntity(snapshot.id);
    } else {
      const trajectory = normalizeTrajectory(snapshot.trajectory);
      const { physics, modelAppearance } = readExtendedEntity({ ...snapshot, trajectory });
      if (entity.model && !sameModelAppearance(entity.modelAppearance.settings, modelAppearance)) {
        const pending = entity.modelAppearance.apply(modelAppearance, texturePool.peek?.(modelAppearance?.material?.textureId));
        if (pending instanceof Promise) {
          entity.modelAppearance.cancelPending();
          throw new GraphicValidationError('modelAppearance.textureFailed', 'Model texture was not prepared.');
        }
      }
      if (!samePhysics(entity.physics, physics)) commitPhysics(entity, normalizePhysics(physics));
      entity.remoteTransformPreview = null;
      const base = validTransforms.get(entity.id);
      const previousMotion = entity.trajectoryPreview ?? entity.trajectoryMotion;
      const previousTrajectory = entity.trajectory;
      cancelTrajectoryPreview(entity);
      const trajectoryChanged = !sameTrajectory(entity.trajectory, trajectory);
      if (entity.trajectory?.enabled && !trajectory?.enabled) entity.rotationPhase = 0;
      const typeChanged = entity.type !== snapshot.type;
      const spec = entity.model ? entity.geometrySpec : describeGeometry(snapshot.type, snapshot.geometryParameters);
      const geometryChanged = typeChanged ||
        !sameGeometryParameters(entity.geometrySpec.overrides, spec.overrides);
      const preview = entity.geometryPreview;
      const reuseGeometry = geometryChanged && preview?.spec.type === spec.type &&
        sameGeometryParameters(preview.spec.overrides, spec.overrides);
      if (reuseGeometry) {
        preview.original.dispose();
        entity.geometryPreview = null;
      } else cancelGeometryPreview(entity);
      const transformChanged = ['position', 'rotation', 'scale'].some((key) =>
        ['x', 'y', 'z'].some((axis) => base[key][axis] !== snapshot[key][axis]),
      );
      const restart = transformChanged ||
        entity.animation.enabled !== snapshot.animation.enabled ||
        entity.animation.axis !== snapshot.animation.axis;
      if (geometryChanged) {
        if (!reuseGeometry) {
          const geometry = createGeometry(spec);
          entity.mesh.geometry.dispose();
          entity.mesh.geometry = geometry;
        }
        entity.geometrySpec = spec;
        restartPhysics(entity);
      }
      entity.type = snapshot.type;
      entity.name = snapshot.name;
      if (!entity.model) applyAppearance(entity, snapshot.color, snapshot.materialMode, snapshot.materialSettings);
      entity.animation = { ...snapshot.animation };
      entity.trajectory = trajectory;
      if (trajectoryChanged) {
        entity.trajectoryMotion = trajectory?.enabled ? createTrajectoryMotion(trajectory) : null;
        if (!restart && previousMotion && entity.trajectoryMotion && previousTrajectory?.points &&
            trajectory.points && sameTrajectory({ ...previousTrajectory, points: null }, { ...trajectory, points: null })) {
          entity.trajectoryMotion.elapsed = previousMotion.elapsed;
          entity.trajectoryMotion.paused = previousMotion.paused;
        }
      }
      entity.lastEditor = snapshot.lastEditor ?? null;
      if (restart) {
        entity.mesh.position.set(snapshot.position.x, snapshot.position.y, snapshot.position.z);
        entity.mesh.rotation.set(snapshot.rotation.x, snapshot.rotation.y, snapshot.rotation.z);
        entity.mesh.scale.set(snapshot.scale.x, snapshot.scale.y, snapshot.scale.z);
        constrainEntity(entity);
      }
      applyVisualPose(entity);
    }
    return entity;
  }

  function replaceEntitiesAtomically(snapshots, keepParked = false) {
    const staging = createEntityRegistry(new THREE.Scene(), texturePool, failedShaders, models, compileModelShader);
    try {
      staging.replaceEntities(snapshots);
      const prepared = staging.takePreparedEntities();
      clearEntities();
      if (!keepParked) {
        for (const entity of parkedModels.values()) releaseMesh(entity);
        parkedModels.clear();
      }
      for (const [entity, transform] of prepared) {
        entities.set(entity.id, entity);
        validTransforms.set(entity.id, transform);
        if (entity.model) entity.checkAppearancePixels = pixels => checkModelPixels(entity, pixels);
        scene.add(entity.mesh);
      }
      selectedEntityId = entities.keys().next().value ?? null;
      onSelectionChange(getSelectedEntity());
    } finally {
      staging.dispose();
    }
  }

  async function prepareAppearanceTextures(snapshots, signal, includeProcedural = false) {
    const releases = [];
    const ids = new Set(snapshots.flatMap(item => [
      item.modelAppearance?.material?.textureId,
      includeProcedural && item.materialSettings?.textureId,
    ]).filter(Boolean));
    if (!ids.size) return;
    let abort;
    try {
      signal.throwIfAborted();
      const cancelled = new Promise((_, reject) => {
        abort = () => reject(signal.reason);
        signal.addEventListener('abort', abort, { once: true });
      });
      await Promise.race([cancelled, Promise.all([...ids].map((id) => new Promise((resolve, reject) => {
        releases.push(texturePool.acquire(id, (texture) => texture ? resolve() :
          reject(new Error('Não foi possível carregar uma textura da cena.'))));
      })))]);
      signal.throwIfAborted();
      return () => { for (const release of releases) release(); };
    } catch (error) {
      for (const release of releases) release();
      throw error;
    } finally {
      if (abort) signal.removeEventListener('abort', abort);
    }
  }

  async function importEntities(snapshots, signal) {
    const release = await prepareAppearanceTextures(snapshots, signal, true);
    try {
      signal.throwIfAborted();
      replaceEntitiesAtomically(snapshots);
    } finally { release?.(); }
  }

  function removeRemoteEntity(id) {
    const entity = entities.get(id);
    if (!entity) return false;
    const previousCreated = onEntityCreated;
    const previousDeleted = onEntityDeleted;
    onEntityCreated = () => {};
    onEntityDeleted = () => {};
    try {
      return removeEntity(id);
    } finally {
      onEntityCreated = previousCreated;
      onEntityDeleted = previousDeleted;
    }
  }

  function getSharedEntities() {
    return getEntities().filter((entity) => !entity.privateModel).map((entity) => serializeEntity(entity));
  }

  function modelBudget(entity) {
    return { ...entity.model.info, pixels: entity.model.info.pixels + entity.modelAppearance.pixels };
  }

  function checkModelPixels(entity, pixels) {
    const total = entity.model.info.pixels + pixels + getEntities().filter(item => item !== entity && item.model)
      .reduce((sum, item) => sum + modelBudget(item).pixels, 0);
    if (total > modelLimits.scenePixels) {
      throw new GraphicValidationError('validation.modelBudget', 'Orçamento de texturas da cena excedido.');
    }
  }

  function modelBudgets() {
    return getEntities().filter(entity => entity.model).map(modelBudget);
  }

  function setPrivateModelsVisible(visible) {
    if (privateVisible === visible && !visible) return parkedModels.size;
    privateVisible = visible;
    if (!visible) {
      for (const [id, entity] of entities) {
        if (!entity.privateModel) continue;
        entity.modelAppearance.cancelPending();
        scene.remove(entity.mesh);
        entities.delete(id);
        parkedModels.set(id, entity);
      }
      if (!entities.has(selectedEntityId)) selectedEntityId = entities.keys().next().value ?? null;
    } else {
      for (const [id, entity] of parkedModels) {
        if (capacityUsed() >= MAX_ENTITIES) break;
        try {
          validateModelBudget([...modelBudgets(), modelBudget(entity)]);
        } catch {
          continue;
        }
        entities.set(id, entity);
        scene.add(entity.mesh);
        selectedEntityId ??= id;
        parkedModels.delete(id);
      }
    }
    onSelectionChange(getSelectedEntity());
    return parkedModels.size;
  }

  function applyEntityBatch(snapshots, replace, authoritative = false) {
    if (!authoritative) {
      const addedIds = new Set(snapshots.map(({ id }) => id).filter((id) => !entities.has(id)));
      requireEntityCapacity(replace ? 0 : entities.size, addedIds.size);
    }
    const previousSelection = selectedEntityId;
    const previousIds = new Set(entities.keys());
    const previousEntity = getSelectedEntity();
    const selectionHandler = onSelectionChange;
    onSelectionChange = () => {};
    try {
      for (const snapshot of snapshots) {
        if (!previousIds.has(snapshot.id)) applyEntitySnapshot(snapshot);
      }
    } catch (error) {
      for (const id of entities.keys()) if (!previousIds.has(id)) removeEntity(id);
      selectedEntityId = previousSelection;
      throw error;
    } finally {
      onSelectionChange = selectionHandler;
    }
    if (replace) {
      onSelectionChange = () => {};
      try {
        for (const id of previousIds) removeEntity(id);
      } finally {
        onSelectionChange = selectionHandler;
      }
    } else if (previousEntity) {
      selectedEntityId = previousSelection;
    }
    if (replace || !previousEntity) onSelectionChange(getSelectedEntity());
  }

  return {
    createEntity,
    duplicateEntity,
    copyEntityProperties,
    applyCopiedProperties,
    canApplyCopiedProperties,
    setModelAppearance,
    canEditModelAppearance,
    prepareAppearanceTextures,
    hasAppearanceDraft() { return [...entities.values()].some(entity => !entity.privateModel && entity.modelAppearance?.pending); },
    cancelAppearanceDrafts() {
      for (const entity of entities.values()) entity.modelAppearance?.cancelPending();
    },
    setPhysics,
    setBaseComponent,
    physicsCommand,
    transitionToTrajectory(id, input) {
      const entity = getEntity(id);
      return Boolean(canEditModelAppearance(id) && entity && !physicsFrozen(entity) &&
        setTrajectory(entity, input, false, false, true));
    },
    readPhysics(id) {
      const entity = getEntity(id);
      return entity ? { settings: entity.physics, state: entity.physicsState && { ...entity.physicsState },
        lowerBound: entity.physics.enabled && entity.physics.floor ? lowerContact(entity) : null } : null;
    },
    resetPhysicsTiming() {
      for (const entity of entities.values()) if (entity.physicsState) entity.physicsState.accumulator = 0;
    },
    hasCopiedProperties,
    setSelectionChangeHandler,
    getEntity,
    getEntities,
    count: () => entities.size,
    capacityUsed,
    setReservedCapacity(provider) { reservedCapacity = provider; },
    setPrivateModelsVisible,
    applyEntityBatch,
    readBaseTransform(id, target) {
      const transform = validTransforms.get(id);
      if (!transform) return false;
      target.position.copy(transform.position);
      target.rotation.copy(transform.rotation);
      target.scale.copy(transform.scale);
      return true;
    },
    getSelectedEntity,
    getSelectedEntityOrThrow,
    selectEntity,
    removeEntity,
    replaceGeometry,
    setGeometry,
    cancelGeometryPreview,
    constrainEntity,
    constrainEntityScale,
    restoreBase,
    updateAnimations,
    refreshShaderFallbacks() {
      for (const entity of entities.values()) entity.materialController?.refreshFallback();
    },
    requiresStrictBounds: (entity) => Boolean(entity.physics?.enabled || entity.trajectory?.enabled ||
      entity.model || shaderDisplacement(effectiveSettings(entity))),
    setAppearance,
    setMaterialSettings,
    cancelMaterialPreview,
    setAnimation,
    setTrajectory,
    cancelTrajectoryPreview,
    applyVisualPose,
    setMutationHandlers,
    applyRemoteTransformPreview(snapshot) {
      const entity = getEntity(snapshot.id);
      if (!entity || entity.editingTransform) return;
      const hadPointPreview = Boolean(entity.remoteTransformPreview &&
        (entity.geometryPreview || entity.trajectoryPreview !== undefined));
      const geometry = snapshot.type === entity.type &&
        !sameGeometryParameters(snapshot.geometryParameters, entity.geometrySpec.overrides);
      const trajectory = !sameTrajectory(snapshot.trajectory, entity.trajectory);
      try {
        if (geometry) setGeometry(entity, entity.type, snapshot.geometryParameters, true, true);
        else if (entity.remoteTransformPreview) cancelGeometryPreview(entity);
        if (trajectory) setTrajectory(entity, snapshot.trajectory, true, Boolean(snapshot.trajectory?.points));
        else if (entity.remoteTransformPreview) cancelTrajectoryPreview(entity);
      } catch {
        cancelGeometryPreview(entity);
        cancelTrajectoryPreview(entity);
      }
      entity.remoteTransformPreview = snapshot;
      applyVisualPose(entity);
      return geometry || trajectory || hadPointPreview;
    },
    clearRemoteTransformPreview(id) {
      const entity = getEntity(id);
      if (!entity?.remoteTransformPreview) return;
      entity.remoteTransformPreview = null;
      cancelGeometryPreview(entity);
      cancelTrajectoryPreview(entity);
      if (!entity.editingTransform) applyVisualPose(entity);
    },
    serializeEntity: (id, pose) => {
      const entity = getEntity(id);
      return entity ? serializeEntity(entity, pose) : null;
    },
    replaceEntities,
    replaceEntitiesAtomically,
    reconcileEntities(snapshots) {
      const ids = new Set(snapshots.map(entity => entity.id));
      const selection = selectedEntityId;
      for (const entity of entities.values()) if (!entity.privateModel && !ids.has(entity.id)) removeRemoteEntity(entity.id);
      for (const snapshot of snapshots) applyEntitySnapshot(snapshot);
      if (entities.has(selection)) selectEntity(selection);
    },
    importEntities,
    takePreparedEntities() {
      const prepared = [...entities.values()].map((entity) => [entity, validTransforms.get(entity.id)]);
      entities.clear();
      validTransforms.clear();
      return prepared;
    },
    dispose() {
      setMutationHandlers();
      onSelectionChange = () => {};
      clearEntities();
      for (const entity of parkedModels.values()) releaseMesh(entity);
      parkedModels.clear();
      validTransforms.clear();
      copiedProperties = null;
      nameCounters.clear();
    },
    applyEntitySnapshot,
    removeRemoteEntity,
    getSharedEntities,
    getPrivateModelNames: () => [
      ...getEntities().filter((entity) => entity.privateModel), ...parkedModels.values(),
    ].map((entity) => entity.name),
  };
}

