import { useEffect, useMemo } from 'react';
import type { MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MathUtils } from 'three';
import type { SceneState } from '../types/tree';
import { getChaosRibbonPoint, getHelixPoint } from './treeMath';

const ribbonVertexShader = `
  uniform float uTime;
  uniform float uProgress;
  attribute vec3 aTargetPos;
  attribute vec3 aTargetNormal;
  varying vec2 vUv;
  varying vec3 vNormalDir;
  varying vec3 vViewDir;
  varying float vMix;

  float cubicInOut(float t) {
    return t < 0.5 ? 4.0 * t * t * t : 0.5 * pow(2.0 * t - 2.0, 3.0) + 1.0;
  }

  void main() {
    vUv = uv;
    float t = cubicInOut(uProgress);
    float driftAngle = (1.0 - t) * uTime * 0.14;
    float c = cos(driftAngle);
    float s = sin(driftAngle);
    vec3 rotatedChaos = vec3(
      position.x * c - position.z * s,
      position.y + sin(uTime * 0.9 + uv.x * 6.28) * 0.35 * (1.0 - t),
      position.x * s + position.z * c
    );
    vec3 rotatedChaosNormal = vec3(
      normal.x * c - normal.z * s,
      normal.y,
      normal.x * s + normal.z * c
    );
    vec3 finalPos = mix(rotatedChaos, aTargetPos, t);
    vec3 finalNormal = normalize(mix(rotatedChaosNormal, aTargetNormal, t));

    vec4 mvPos = modelViewMatrix * vec4(finalPos, 1.0);
    vNormalDir = normalize(normalMatrix * finalNormal);
    vViewDir = normalize(-mvPos.xyz);
    vMix = t;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const ribbonFragmentShader = `
  uniform float uTime;
  uniform float uDrawProgress;
  uniform float uOpacity;
  uniform float uAudioEnergy;
  uniform vec3 uColor;
  varying vec2 vUv;
  varying vec3 vNormalDir;
  varying vec3 vViewDir;
  varying float vMix;

  void main() {
    float drawGate = max(uDrawProgress, 1.0 - vMix);
    if (vUv.x > drawGate || uOpacity <= 0.01) discard;

    float fresnel = pow(1.0 - abs(dot(normalize(vNormalDir), normalize(vViewDir))), 1.4);
    float core = 0.85 + fresnel * 0.9;
    float wave = 0.85 + 0.15 * sin(vUv.x * 28.0 - uTime * 3.0);

    // Bright comet-head highlight right behind the ascending crystal star
    float tipDist = max(0.0, uDrawProgress - vUv.x);
    float cometTip = exp(-tipDist * 38.0) * step(uDrawProgress, 0.999) * 2.2 * vMix;
    float edgeFade = smoothstep(0.0, 0.018, vUv.x);

    vec3 color = uColor * (core * wave + cometTip + uAudioEnergy * 0.45) * 1.42;
    gl_FragColor = vec4(color, uOpacity * edgeFade);
    #include <colorspace_fragment>
  }
`;

export default function SpiralRibbon({
  sceneState,
  color,
  ribbonDrawRef,
  audioEnergyRef,
}: {
  sceneState: SceneState;
  color: string;
  ribbonDrawRef: MutableRefObject<number>;
  audioEnergyRef: MutableRefObject<number>;
}) {
  const geometry = useMemo(() => {
    const samples = 210;
    const chaosPoints = Array.from({ length: samples }, (_, i) =>
      getChaosRibbonPoint(i / (samples - 1)),
    );
    const formedPoints = Array.from({ length: samples }, (_, i) => getHelixPoint(i / (samples - 1)));
    const chaosGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(chaosPoints), 220, 0.08, 8, false);
    const formedGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(formedPoints), 220, 0.075, 8, false);

    chaosGeo.setAttribute(
      'aTargetPos',
      new THREE.BufferAttribute((formedGeo.getAttribute('position').array as Float32Array).slice(), 3),
    );
    chaosGeo.setAttribute(
      'aTargetNormal',
      new THREE.BufferAttribute((formedGeo.getAttribute('normal').array as Float32Array).slice(), 3),
    );
    formedGeo.dispose();
    return chaosGeo;
  }, []);

  useEffect(() => () => geometry.dispose(), [geometry]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uProgress: { value: 1 },
      uDrawProgress: { value: 0 },
      uOpacity: { value: 1 },
      uAudioEnergy: { value: 0 },
      uColor: { value: new THREE.Color() },
    }),
    [],
  );

  useEffect(() => {
    uniforms.uColor.value.set(color);
  }, [color, uniforms]);

  useFrame((state, delta) => {
    uniforms.uTime.value = state.clock.elapsedTime;
    uniforms.uDrawProgress.value = ribbonDrawRef.current;
    uniforms.uAudioEnergy.value = audioEnergyRef.current;
    uniforms.uProgress.value = MathUtils.damp(
      uniforms.uProgress.value,
      sceneState === 'FORMED' ? 1 : 0,
      2.6,
      delta,
    );
    uniforms.uOpacity.value = MathUtils.damp(
      uniforms.uOpacity.value,
      sceneState === 'FORMED' ? 0.95 : 0.72,
      3.5,
      delta,
    );
  });

  return (
    <mesh geometry={geometry} frustumCulled={false}>
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={ribbonVertexShader}
        fragmentShader={ribbonFragmentShader}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </mesh>
  );
}
