import { GraphicValidationError } from '../i18n/validation.js';
import limits from '../../backend/Laboratorio.Collaboration/Contracts/RoomLimits.json' with { type: 'json' };

export const MAX_ENTITIES = limits.entities;
export const CAPACITY_MESSAGE = 'A cena atingiu o limite de ' + MAX_ENTITIES +
  ' objetos. Exclua um objeto antes de adicionar outro.';

export function requireEntityCapacity(count, additional = 1) {
  if (count + additional > MAX_ENTITIES) throw new GraphicValidationError('validation.objectLimit', CAPACITY_MESSAGE, { limit: MAX_ENTITIES });
}
