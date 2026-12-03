import { useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MathUtils } from 'three';
import type { SceneState } from '../types/tree';
import { getLayeredTreePoint, sampleChaosGalaxyPoint } from './treeMath';

const foliageVertexShader = `
  uniform float uTime;
  uniform float uProgress;
  uniform float uReveal;
  uniform float uAudioEnergy;
  attribute vec3 aTargetPos;
  attribute float aRandom;
  attribute float aDepth;
  attribute float aNormY;
  varying float vMix;
  varying float vRandom;
  varying float vDepth;
  varying float vRevealAlpha;
  varying float vIgniteFlash;
  varying float vAudio;

  float cubicInOut(float t) {
    return t < 0.5 ? 4.0 * t * t * t : 0.5 * pow(2.0 * t - 2.0, 3.0) + 1.0;
  }

  void main() {
    float t = cubicInOut(uProgress);
    float swirlAngle = (1.0 - t) * uTime * 0.14;
    float cs = cos(swirlAngle);
    float sn = sin(swirlAngle);
    vec3 chaosPos = vec3(
      position.x * cs - position.z * sn,
      position.y + sin(uTime * 0.9 + aRandom * 6.283) * 0.32 * (1.0 - t),
      position.x * sn + position.z * cs
    );
    vec3 noise = vec3(
      sin(uTime * 1.5 + position.x),
      cos(uTime + position.y),
      sin(uTime * 1.5 + position.z)
    ) * (0.14 + uAudioEnergy * 0.08);
    vec3 finalPos = mix(chaosPos, aTargetPos, t) + noise;
    vec4 mvPosition = modelViewMatrix * vec4(finalPos, 1.0);

    float waveReveal = smoothstep(aNormY - 0.08, aNormY + 0.03, uReveal);
    float chaosOverride = 1.0 - t;
    float vis = max(waveReveal, chaosOverride);
    float ignite = smoothstep(0.08, 0.0, abs(uReveal - aNormY)) * step(uReveal, 0.995) * t;

    float audioScale = 1.0 + uAudioEnergy * 0.18;
    float chaosScale = 1.0 + (1.0 - t) * 0.24;
    gl_PointSize = ((70.0 + ignite * 24.0) * (0.85 + aRandom * 1.15) * audioScale * chaosScale * vis) / max(8.0, -mvPosition.z);
    gl_Position = projectionMatrix * mvPosition;
    vMix = t;
    vRandom = aRandom;
    vDepth = aDepth;
    vRevealAlpha = vis;
    vIgniteFlash = ignite;
    vAudio = uAudioEnergy;
  }
`;

const foliageFragmentShader = `
  uniform vec3 uColor;
  uniform vec3 uTipColor;
  uniform vec3 uAccentColor;
  uniform float uTime;
  varying float vMix;
  varying float vRandom;
  varying float vDepth;
  varying float vRevealAlpha;
  varying float vIgniteFlash;
  varying float vAudio;

  void main() {
    if (vRevealAlpha <= 0.01) discard;
    float r = distance(gl_PointCoord, vec2(0.5));
    if (r > 0.5) discard;
    float softEdge = smoothstep(0.5, 0.12, r);
    float twinkle = 0.8 + 0.2 * sin(uTime * 2.2 + vRandom * 6.28318);
    float sparkle = step(0.978, fract(vRandom * 137.0 + uTime * 0.12));
    float depthShade = mix(0.45, 1.25, vDepth);
    vec3 shadedBody = mix(uColor * depthShade, uTipColor, smoothstep(0.55, 1.0, vDepth) * 0.55);
    vec3 chaosBody = mix(uColor * 0.85, uTipColor * 1.05, 0.35 + vRandom * 0.45);
    vec3 canopyColor = mix(chaosBody, shadedBody, vMix);
    vec3 finalColor = canopyColor * twinkle
      + uAccentColor * (sparkle * (0.68 + vAudio * 0.55) + vIgniteFlash * 0.85);
    gl_FragColor = vec4(finalColor * (1.0 + vAudio * 0.22), softEdge * vRevealAlpha);
    #include <colorspace_fragment>
  }
`;

export default function TreeFoliage({
  state,
  count,
  color,
  tipColor,
  accentColor,
  revealRef,
  audioEnergyRef,
}: {
  state: SceneState;
  count: number;
  color: string;
  tipColor: string;
  accentColor: string;
  revealRef: MutableRefObject<number>;
  audioEnergyRef: MutableRefObject<number>;
}) {
  const materialRef = useRef<THREE.ShaderMaterial>(null);

  const geometry = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const targetPositions = new Float32Array(count * 3);
    const randoms = new Float32Array(count);
    const depths = new Float32Array(count);
    const normYs = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      const chaos = sampleChaosGalaxyPoint(2.2, 23.0, -8.8, 15.0);
      positions[i * 3] = chaos.x;
      positions[i * 3 + 1] = chaos.y;
      positions[i * 3 + 2] = chaos.z;
      const point = getLayeredTreePoint();
      targetPositions.set(point.position, i * 3);
      randoms[i] = Math.random();
      depths[i] = point.depth;
      normYs[i] = point.normalizedY;
    }

    const bufferGeometry = new THREE.BufferGeometry();
    bufferGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    bufferGeometry.setAttribute('aTargetPos', new THREE.BufferAttribute(targetPositions, 3));
    bufferGeometry.setAttribute('aRandom', new THREE.BufferAttribute(randoms, 1));
    bufferGeometry.setAttribute('aDepth', new THREE.BufferAttribute(depths, 1));
    bufferGeometry.setAttribute('aNormY', new THREE.BufferAttribute(normYs, 1));
    return bufferGeometry;
  }, [count]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uColor: { value: new THREE.Color() },
      uTipColor: { value: new THREE.Color() },
      uAccentColor: { value: new THREE.Color() },
      uProgress: { value: 1 },
      uReveal: { value: 0 },
      uAudioEnergy: { value: 0 },
    }),
    [],
  );

  useEffect(() => {
    uniforms.uColor.value.set(color);
    uniforms.uTipColor.value.set(tipColor);
    uniforms.uAccentColor.value.set(accentColor);
  }, [color, tipColor, accentColor, uniforms]);

  useFrame((rootState, delta) => {
    uniforms.uTime.value = rootState.clock.elapsedTime;
    uniforms.uReveal.value = revealRef.current;
    uniforms.uAudioEnergy.value = audioEnergyRef.current;
    uniforms.uProgress.value = MathUtils.damp(
      uniforms.uProgress.value,
      state === 'FORMED' ? 1 : 0,
      3.2,
      delta,
    );
  });

  return (
    <points geometry={geometry} frustumCulled={false}>
      <shaderMaterial
        ref={materialRef}
        uniforms={uniforms}
        vertexShader={foliageVertexShader}
        fragmentShader={foliageFragmentShader}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}
