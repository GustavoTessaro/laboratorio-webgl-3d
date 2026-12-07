import { REVISION } from 'three';
import { t } from '../i18n/index.js';

export const threeVersion = `Three.js r${REVISION}`;
export const importThree = "import * as THREE from 'three';";
export const decimal = (value) => Number(value.toFixed(6));
export const official = (name) => ({ label: name, url: `https://threejs.org/docs/pages/${name}.html` });
export const literal = JSON.stringify;

export function selectedFields(source, keys) {
  return Object.fromEntries(keys.map((key) => [key, source[key]]));
}

export function localizedRows(values, label, units = {}) {
  return Object.entries(values).map(([key, value]) => ({
    label: label(key),
    value: typeof value === 'boolean' ? t(value ? 'education.geometry.enabled' : 'education.geometry.disabled') : value,
    unit: units[key],
  }));
}

export function capture(value, source) {
  return { key: JSON.stringify([value, source]), value, source };
}
