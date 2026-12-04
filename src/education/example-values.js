import { REVISION } from 'three';

export const threeVersion = `Three.js r${REVISION}`;
export const importThree = "import * as THREE from 'three';";
export const decimal = (value) => Number(value.toFixed(6));
export const official = (name) => ({ label: name, url: `https://threejs.org/docs/pages/${name}.html` });
export const literal = JSON.stringify;

export function selectedFields(source, keys) {
  return Object.fromEntries(keys.map((key) => [key, source[key]]));
}

export function valueRows(values, labels, units = {}) {
  return Object.entries(values).map(([key, value]) => ({
    label: labels[key] ?? key,
    value: typeof value === 'boolean' ? (value ? 'Sim' : 'Não') : value,
    unit: units[key],
  }));
}

export function capture(value, source) {
  return { key: JSON.stringify([value, source]), value, source };
}
