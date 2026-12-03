import { useEffect, useMemo } from 'react';
import type { MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MathUtils } from 'three';
import type { ScenePalette } from '../sceneSettings';
import type { SceneState } from '../types/tree';
import { buildDecorParticleAttributes } from './treeMath';

const decorVertexShader = `
  uniform float uTime;
  uniform float uProgress;
  uniform float uReveal;
  uniform float uAudioEnergy;
  attribute vec3 aTargetPos;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aRandom;
  attribute float aTwinkle;
  attribute float aNormY;
  attribute float aReactive;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vPulse;

  float cubicInOut(float t) {
    return t < 0.5 ? 4.0 * t * t * t : 0.5 * pow(2.0 * t - 2.0, 3.0) + 1.0;
  }

  void main() {
    float t = cubicInOut(uProgress);
    vec3 noise = vec3(
      sin(uTime * 1.4 + aRandom * 12.0),
      cos(uTime * 1.1 + aRandom * 8.0),
      sin(uTime * 1.7 + aRandom * 6.0)
    ) * (0.18 - t * 0.1);
    vec3 finalPos = mix(position, aTargetPos, t) + noise;
    vec4 mvPosition = modelViewMatrix * vec4(finalPos, 1.0);

    float waveReveal = smoothstep(aNormY - 0.08, aNormY + 0.04, uReveal);
    float vis = max(waveReveal, 1.0 - t);

    float twinkle = 0.72 + 0.28 * sin(uTime * aTwinkle + aRandom * 6.28318);
    float audioBoost = 1.0 + uAudioEnergy * aReactive * 0.65;
    float chaosBoost = 1.0 + (1.0 - t) * 0.42;
    gl_PointSize = aSize * twinkle * audioBoost * chaosBoost * vis * (145.0 / max(8.0, -mvPosition.z));
    gl_Position = projectionMatrix * mvPosition;
    vColor = aColor;
    vAlpha = mix(0.92, 1.0, t) * twinkle * vis;
    vPulse = 1.0 + uAudioEnergy * aReactive * 0.48 + (1.0 - t) * 0.28;
  }
`;

const decorFragmentShader = `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vPulse;

  void main() {
    if (vAlpha <= 0.01) discard;
    float r = distance(gl_PointCoord, vec2(0.5));
    if (r > 0.5) discard;
    float glow = smoothstep(0.5, 0.05, r);
    float core = smoothstep(0.18, 0.0, r);
    vec3 color = (vColor * (0.62 + glow * 1.45) + vec3(core * 0.3)) * vPulse;
    gl_FragColor = vec4(color, vAlpha * (glow * 0.85 + core * 0.15));
    #include <colorspace_fragment>
  }
`;

export default function ParticleDecorations({
  state,
  elementCount,
  lightCount,
  palette,
  revealRef,
  audioEnergyRef,
}: {
  state: SceneState;
  elementCount: number;
  lightCount: number;
  palette: ScenePalette;
  revealRef: MutableRefObject<number>;
  audioEnergyRef: MutableRefObject<number>;
}) {
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uProgress: { value: 1 },
      uReveal: { value: 0 },
      uAudioEnergy: { value: 0 },
    }),
    [],
  );

  const geometry = useMemo(
    () => buildDecorParticleAttributes(elementCount, lightCount, palette),
    [elementCount, lightCount, palette],
  );

  useEffect(() => () => geometry.dispose(), [geometry]);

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
        uniforms={uniforms}
        vertexShader={decorVertexShader}
        fragmentShader={decorFragmentShader}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}
