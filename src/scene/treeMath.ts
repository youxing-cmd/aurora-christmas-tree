import * as THREE from 'three';
import { TREE_DIMENSIONS } from '../config/kitConfig';
import type { ScenePalette } from '../sceneSettings';

export const getHelixPoint = (t: number): THREE.Vector3 => {
  const { height, radius } = TREE_DIMENSIONS;
  const clamped = Math.max(0, Math.min(1, t));
  const y = -height / 2 + clamped * (height + 1.45);
  const currentRadius = (radius + 0.9) * Math.pow(1 - clamped, 0.92);
  const angle = clamped * Math.PI * 13;
  return new THREE.Vector3(
    currentRadius * Math.cos(angle),
    y,
    currentRadius * Math.sin(angle),
  );
};

export const getChaosRibbonPoint = (t: number): THREE.Vector3 => {
  const clamped = Math.max(0, Math.min(1, t));
  const angle = clamped * Math.PI * 5;
  const radius = 12.2 + 9.2 * Math.sin(clamped * Math.PI);
  const y = -3.8 + clamped * 11.4 + Math.sin(angle * 0.8 + 0.6) * 3.4;
  return new THREE.Vector3(
    radius * Math.cos(angle),
    Math.max(-7.8, y),
    radius * Math.sin(angle) * 0.88,
  );
};

export const sampleChaosGalaxyPoint = (
  minR = 3.5,
  maxR = 23.0,
  minY = -8.6,
  maxY = 14.5,
): THREE.Vector3 => {
  const arm = Math.floor(Math.random() * 3);
  const frac = Math.pow(Math.random(), 0.78);
  const r = minR + frac * (maxR - minR);
  const angle = arm * ((Math.PI * 2) / 3) + frac * 3.6 + (Math.random() - 0.5) * 1.1;
  const envelope = 0.45 + 0.55 * (1 - frac * 0.65);
  const midY = (minY + maxY) * 0.5;
  const halfY = (maxY - minY) * 0.5 * envelope;
  const y = Math.max(minY, Math.min(maxY, midY + (Math.random() - 0.5) * 2 * halfY));
  return new THREE.Vector3(r * Math.cos(angle), y, r * Math.sin(angle));
};

export const getLayeredTreePoint = (): {
  position: [number, number, number];
  depth: number;
  normalizedY: number;
} => {
  const { height, radius } = TREE_DIMENSIONS;
  const tierCount = 8;
  const rawU = Math.pow(Math.random(), 0.72);
  const y = rawU * height - height / 2;
  const normalizedY = (y + height / 2) / height;

  const tierPhase = (normalizedY * tierCount) % 1;
  const tierFlare = 0.76 + 0.3 * (1 - tierPhase);
  const coneRadius = radius * (1 - normalizedY * 0.96) * tierFlare;

  const theta = Math.random() * Math.PI * 2;
  const lobeCount = 5 + Math.floor((1 - normalizedY) * 4);
  const lobeScale = 0.88 + 0.14 * Math.sin(theta * lobeCount + normalizedY * 5.0);

  const radialBias = Math.pow(Math.random(), 0.45);
  const r = coneRadius * lobeScale * radialBias;
  const droop = -0.35 * radialBias * (1 - normalizedY * 0.5);

  return {
    position: [r * Math.cos(theta), y + droop, r * Math.sin(theta)],
    depth: radialBias,
    normalizedY,
  };
};

export const buildDecorParticleAttributes = (
  elementCount: number,
  lightCount: number,
  palette: ScenePalette,
) => {
  const positions: number[] = [];
  const targetPositions: number[] = [];
  const colors: number[] = [];
  const sizes: number[] = [];
  const randoms: number[] = [];
  const twinkles: number[] = [];
  const normYs: number[] = [];
  const reactiveWeights: number[] = [];

  const { height, radius: treeRadius } = TREE_DIMENSIONS;

  const pushParticle = (
    chaosPos: THREE.Vector3,
    targetPos: THREE.Vector3,
    color: THREE.Color,
    size: number,
    twinkle: number,
    normY: number,
    reactiveWeight = 0.4,
  ) => {
    positions.push(chaosPos.x, chaosPos.y, chaosPos.z);
    targetPositions.push(targetPos.x, targetPos.y, targetPos.z);
    colors.push(color.r, color.g, color.b);
    sizes.push(size);
    randoms.push(Math.random());
    twinkles.push(twinkle);
    normYs.push(normY);
    reactiveWeights.push(reactiveWeight);
  };

  // Shimmering fairy aura wisps tucked along tree branches -> swirling nebula arms in CHAOS
  const auraCount = Math.max(240, elementCount * 3);
  for (let i = 0; i < auraCount; i += 1) {
    const normY = Math.random();
    const y = normY * height - height / 2;
    const r = treeRadius * (1 - normY * 0.95) * (0.45 + Math.random() * 0.62);
    const theta = Math.random() * Math.PI * 2;
    const targetPos = new THREE.Vector3(r * Math.cos(theta), y, r * Math.sin(theta));
    const chaosPos = sampleChaosGalaxyPoint(3.0, 24.5, -8.8, 15.0);
    const color = new THREE.Color(
      i % 3 === 0 ? palette.foliageTip : i % 2 === 0 ? palette.silver : palette.gold,
    ).multiplyScalar(1.24);
    pushParticle(
      chaosPos,
      targetPos,
      color,
      1.2 + Math.random() * 0.95,
      1.2 + Math.random() * 2.2,
      normY,
      0.55,
    );
  }

  // Upper celestial halo stardust that blooms vividly during explosion
  const crownCount = Math.round(elementCount * 0.65);
  for (let i = 0; i < crownCount; i += 1) {
    const normY = 0.25 + Math.random() * 0.75;
    const y = normY * height - height / 2;
    const r = (treeRadius * (1 - normY * 0.9) + 0.5) * (0.65 + Math.random() * 0.45);
    const theta = Math.random() * Math.PI * 2;
    const targetPos = new THREE.Vector3(r * Math.cos(theta), y, r * Math.sin(theta));
    const chaosPos = sampleChaosGalaxyPoint(7.5, 26.0, -4.5, 16.5);
    const color = new THREE.Color(
      i % 2 === 0 ? palette.auroraPrimary : palette.auroraSecondary,
    ).multiplyScalar(1.35);
    pushParticle(
      chaosPos,
      targetPos,
      color,
      1.5 + Math.random() * 1.15,
      1.5 + Math.random() * 2.5,
      normY,
      0.8,
    );
  }

  // Warm/colored tree fairy lights
  for (let i = 0; i < lightCount; i += 1) {
    const chaosPos = sampleChaosGalaxyPoint(3.8, 24.0, -8.5, 15.5);
    const normY = Math.random();
    const y = normY * height - height / 2;
    const r = treeRadius * (1 - normY) + 0.32;
    const theta = Math.random() * Math.PI * 2;
    const targetPos = new THREE.Vector3(r * Math.cos(theta), y, r * Math.sin(theta));
    const color = new THREE.Color(
      palette.lights[Math.floor(Math.random() * palette.lights.length)],
    ).multiplyScalar(1.7);
    pushParticle(
      chaosPos,
      targetPos,
      color,
      2.3 + Math.random() * 1.35,
      1.8 + Math.random() * 2.8,
      normY,
      1.0,
    );
  }

  const bufferGeometry = new THREE.BufferGeometry();
  bufferGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  bufferGeometry.setAttribute(
    'aTargetPos',
    new THREE.BufferAttribute(new Float32Array(targetPositions), 3),
  );
  bufferGeometry.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(colors), 3));
  bufferGeometry.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(sizes), 1));
  bufferGeometry.setAttribute('aRandom', new THREE.BufferAttribute(new Float32Array(randoms), 1));
  bufferGeometry.setAttribute('aTwinkle', new THREE.BufferAttribute(new Float32Array(twinkles), 1));
  bufferGeometry.setAttribute('aNormY', new THREE.BufferAttribute(new Float32Array(normYs), 1));
  bufferGeometry.setAttribute(
    'aReactive',
    new THREE.BufferAttribute(new Float32Array(reactiveWeights), 1),
  );
  return bufferGeometry;
};
