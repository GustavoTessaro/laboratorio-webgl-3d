import { REVISION } from 'three';

export const threeVersion = `Three.js r${REVISION}`;
export const importThree = "import * as THREE from 'three';";
export const decimal = (value) => Number(value.toFixed(6));
export const official = (name) => ({ label: name, url: `https://threejs.org/docs/pages/${name}.html` });
