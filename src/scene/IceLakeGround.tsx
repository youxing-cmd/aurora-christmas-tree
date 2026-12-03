import { useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const lakeVertexShader = `
  varying vec3 vWorldPos;

  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorldPos = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const lakeFragmentShader = `
  uniform float uTime;
  uniform vec3 uLakeBase;
  uniform vec3 uHorizonColor;
  uniform vec3 uAuroraPrimary;
  uniform vec3 uAuroraSecondary;
  uniform vec3 uAccentColor;
  uniform float uReveal;
  uniform float uStarGlow;
  uniform float uAudioEnergy;
  varying vec3 vWorldPos;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.12);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 xz = vWorldPos.xz;
    float r = length(xz);

    // Subtle crystalline ice facets + gentle water ripple perturbation
    float iceFacet = noise(xz * 0.16) * 0.55 + noise(xz * 0.42 + vec2(3.1, -1.7)) * 0.45;
    float ripple = sin(r * 0.72 - uTime * 1.15) * 0.015 + sin(xz.x * 0.25 + uTime * 0.7) * 0.02;

    // Mirrored Aurora reflections shimmering seamlessly across the frozen lake (periodic in 2D dir, no atan seam)
    vec2 dir = xz / max(r, 0.001);
    float auroraBandA = smoothstep(
      0.34,
      0.86,
      noise(dir * 2.4 + vec2(r * 0.025 + uTime * 0.045 + ripple * 3.5, -uTime * 0.025))
    );
    float auroraBandB = smoothstep(
      0.38,
      0.88,
      noise(dir * 2.9 + vec2(-uTime * 0.035 + 2.5, r * 0.022 + 1.2))
    );
    float lakeZone = smoothstep(4.0, 26.0, r) * (1.0 - smoothstep(78.0, 118.0, r));
    vec3 auroraRefl =
      (uAuroraPrimary * auroraBandA * 0.44 + uAuroraSecondary * auroraBandB * 0.36) *
      lakeZone *
      (0.75 + iceFacet * 0.5);

    // Tree core reflection glow + stage 1 hovering star shimmer beneath [0, 0]
    float centerGlow = exp(-(r * r) / 150.0) * (0.28 + uReveal * 0.48 + uAudioEnergy * 0.25);
    float starSpot = exp(-(r * r) / 14.0) * (0.35 + uStarGlow * 0.75) * (0.7 + 0.3 * sin(xz.x * 2.5 + uTime * 4.0));
    float ringWave = smoothstep(0.85, 1.0, sin(r * 0.55 - uTime * 1.6)) * exp(-r * 0.055) * 0.14;

    vec3 col = uLakeBase + vec3(0.02, 0.035, 0.055) * iceFacet;
    col += auroraRefl;
    col += mix(uAuroraPrimary, uAccentColor, 0.6) * centerGlow * 0.55;
    col += uAccentColor * (starSpot + ringWave);

    // Distance atmospheric horizon blend
    float horizonMix = smoothstep(66.0, 116.0, r);
    col = mix(col, uHorizonColor * 0.85, horizonMix);

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

const rippleVertexShader = `
  uniform float uTime;
  uniform float uRippleExpand;
  uniform float uAudioEnergy;
  attribute float aRadius;
  attribute float aAngle;
  attribute float aSpeed;
  attribute float aRandom;
  varying float vAlpha;

  void main() {
    float angle = aAngle + uTime * aSpeed;
    float radius = aRadius * uRippleExpand + sin(uTime * 1.4 + aRandom * 6.283) * 0.35;
    vec3 pos = vec3(
      cos(angle) * radius,
      sin(uTime * 1.8 + aRandom * 10.0) * 0.09,
      sin(angle) * radius
    );
    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float twinkle = 0.6 + 0.4 * sin(uTime * 2.4 + aRandom * 12.0);
    gl_PointSize = (2.1 + aRandom * 1.6) * (1.0 + uAudioEnergy * 0.35) * (145.0 / max(12.0, -mvPosition.z));
    gl_Position = projectionMatrix * mvPosition;
    vAlpha = clamp(uRippleExpand, 0.0, 1.0) * twinkle * 0.88;
  }
`;

const rippleFragmentShader = `
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    float r = distance(gl_PointCoord, vec2(0.5));
    if (r > 0.5) discard;
    float glow = smoothstep(0.5, 0.05, r);
    gl_FragColor = vec4(uColor * (0.9 + glow * 0.9), glow * vAlpha);
    #include <colorspace_fragment>
  }
`;

export default function IceLakeGround({
  lakeBase,
  horizonColor,
  auroraPrimary,
  auroraSecondary,
  accentColor,
  revealRef,
  rippleExpandRef,
  starGlowRef,
  audioEnergyRef,
}: {
  lakeBase: string;
  horizonColor: string;
  auroraPrimary: string;
  auroraSecondary: string;
  accentColor: string;
  revealRef: MutableRefObject<number>;
  rippleExpandRef: MutableRefObject<number>;
  starGlowRef: MutableRefObject<number>;
  audioEnergyRef: MutableRefObject<number>;
}) {
  const meshRef = useRef<THREE.Mesh>(null);

  const lakeUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uLakeBase: { value: new THREE.Color() },
      uHorizonColor: { value: new THREE.Color() },
      uAuroraPrimary: { value: new THREE.Color() },
      uAuroraSecondary: { value: new THREE.Color() },
      uAccentColor: { value: new THREE.Color() },
      uReveal: { value: 0 },
      uStarGlow: { value: 0 },
      uAudioEnergy: { value: 0 },
    }),
    [],
  );

  const rippleUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uRippleExpand: { value: 0 },
      uAudioEnergy: { value: 0 },
      uColor: { value: new THREE.Color() },
    }),
    [],
  );

  useEffect(() => {
    lakeUniforms.uLakeBase.value.set(lakeBase);
    lakeUniforms.uHorizonColor.value.set(horizonColor);
    lakeUniforms.uAuroraPrimary.value.set(auroraPrimary);
    lakeUniforms.uAuroraSecondary.value.set(auroraSecondary);
    lakeUniforms.uAccentColor.value.set(accentColor);
    rippleUniforms.uColor.value.set(accentColor);
  }, [lakeBase, horizonColor, auroraPrimary, auroraSecondary, accentColor, lakeUniforms, rippleUniforms]);

  const rippleGeometry = useMemo(() => {
    const count = 720;
    const positions = new Float32Array(count * 3);
    const radii = new Float32Array(count);
    const angles = new Float32Array(count);
    const speeds = new Float32Array(count);
    const randoms = new Float32Array(count);
    const ringRadii = [10.4, 13.8, 17.6];

    for (let i = 0; i < count; i += 1) {
      const band = i % ringRadii.length;
      const baseR = ringRadii[band];
      const jitter = (Math.random() - 0.5) * 1.1;
      radii[i] = baseR + jitter;
      angles[i] = (i / count) * Math.PI * 2 + Math.random() * 0.2;
      speeds[i] = (band % 2 === 0 ? 1 : -1) * (0.08 + band * 0.025);
      randoms[i] = Math.random();
      positions[i * 3] = Math.cos(angles[i]) * radii[i];
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = Math.sin(angles[i]) * radii[i];
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aRadius', new THREE.BufferAttribute(radii, 1));
    geometry.setAttribute('aAngle', new THREE.BufferAttribute(angles, 1));
    geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geometry.setAttribute('aRandom', new THREE.BufferAttribute(randoms, 1));
    return geometry;
  }, []);

  useEffect(() => () => rippleGeometry.dispose(), [rippleGeometry]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    lakeUniforms.uTime.value = t;
    lakeUniforms.uReveal.value = revealRef.current;
    lakeUniforms.uStarGlow.value = starGlowRef.current;
    lakeUniforms.uAudioEnergy.value = audioEnergyRef.current;

    rippleUniforms.uTime.value = t;
    rippleUniforms.uRippleExpand.value = rippleExpandRef.current;
    rippleUniforms.uAudioEnergy.value = audioEnergyRef.current;
  });

  return (
    <group>
      <mesh
        ref={meshRef}
        position={[0, -15.65, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        frustumCulled={false}
      >
        <circleGeometry args={[124, 64]} />
        <shaderMaterial
          uniforms={lakeUniforms}
          vertexShader={lakeVertexShader}
          fragmentShader={lakeFragmentShader}
          depthWrite
        />
      </mesh>
      <points
        position={[0, -15.42, 0]}
        geometry={rippleGeometry}
        frustumCulled={false}
      >
        <shaderMaterial
          uniforms={rippleUniforms}
          vertexShader={rippleVertexShader}
          fragmentShader={rippleFragmentShader}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
}
