import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const snowVertexShader = `
  uniform float uTime;
  attribute float aSpeed;
  attribute float aSize;
  attribute float aPhase;
  attribute float aSway;
  varying float vAlpha;

  void main() {
    float heightSpan = 56.0;
    float y = mod(position.y - uTime * aSpeed + 26.0, heightSpan) - 24.0;
    float x = position.x + sin(uTime * 0.65 + aPhase) * aSway;
    float z = position.z + cos(uTime * 0.55 + aPhase * 1.3) * aSway;
    vec4 mvPosition = modelViewMatrix * vec4(x, y, z, 1.0);
    gl_PointSize = aSize * (180.0 / max(12.0, -mvPosition.z));
    gl_Position = projectionMatrix * mvPosition;
    float edgeFade = smoothstep(-24.0, -16.0, y) * (1.0 - smoothstep(24.0, 32.0, y));
    vAlpha = edgeFade * (0.45 + 0.45 * sin(uTime * 1.2 + aPhase));
  }
`;

const snowFragmentShader = `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;

  void main() {
    float r = distance(gl_PointCoord, vec2(0.5));
    if (r > 0.5) discard;
    float flake = smoothstep(0.5, 0.08, r);
    gl_FragColor = vec4(uColor, flake * vAlpha * uOpacity);
    #include <colorspace_fragment>
  }
`;

export default function Snowfall({
  count,
  intensity,
  color,
}: {
  count: number;
  intensity: number;
  color: string;
}) {
  const particleCount = Math.max(0, Math.round(count * intensity));

  const geometry = useMemo(() => {
    const positions = new Float32Array(particleCount * 3);
    const speeds = new Float32Array(particleCount);
    const sizes = new Float32Array(particleCount);
    const phases = new Float32Array(particleCount);
    const sways = new Float32Array(particleCount);

    for (let i = 0; i < particleCount; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 68;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 56;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 68;
      speeds[i] = 1.6 + Math.random() * 2.8;
      sizes[i] = 0.8 + Math.random() * 1.8;
      phases[i] = Math.random() * Math.PI * 2;
      sways[i] = 0.6 + Math.random() * 1.8;
    }

    const bufferGeometry = new THREE.BufferGeometry();
    bufferGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    bufferGeometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    bufferGeometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    bufferGeometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    bufferGeometry.setAttribute('aSway', new THREE.BufferAttribute(sways, 1));
    return bufferGeometry;
  }, [particleCount]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uColor: { value: new THREE.Color() },
      uOpacity: { value: 0.7 },
    }),
    [],
  );

  useEffect(() => {
    uniforms.uColor.value.set(color);
    uniforms.uOpacity.value = Math.min(0.9, 0.35 + intensity * 0.55);
  }, [color, intensity, uniforms]);

  useFrame((rootState) => {
    uniforms.uTime.value = rootState.clock.elapsedTime;
  });

  if (particleCount <= 0) return null;

  return (
    <points geometry={geometry} frustumCulled={false}>
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={snowVertexShader}
        fragmentShader={snowFragmentShader}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}
