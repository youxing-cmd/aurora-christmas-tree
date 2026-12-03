import { useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { TREE_DIMENSIONS } from '../config/kitConfig';
import type { SceneState } from '../types/tree';

const flareVertexShader = `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const flareFragmentShader = `
  uniform float uTime;
  uniform float uFlash;
  uniform float uAudioEnergy;
  uniform vec3 uColor;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float core = exp(-(r * r) * 18.0);
    float hRay = exp(-abs(p.y) * 28.0) * exp(-abs(p.x) * 2.4);
    float vRay = exp(-abs(p.x) * 28.0) * exp(-abs(p.y) * 2.4);

    vec2 diagA = vec2(p.x + p.y, p.x - p.y) * 0.7071;
    float dRayA = exp(-abs(diagA.x) * 34.0) * exp(-abs(diagA.y) * 4.2);
    float dRayB = exp(-abs(diagA.y) * 34.0) * exp(-abs(diagA.x) * 4.2);

    float pulse = 0.88 + 0.12 * sin(uTime * 2.6) + uAudioEnergy * 0.35 + uFlash * 1.45;
    float glow = (core * 1.3 + hRay + vRay + (dRayA + dRayB) * 0.65) * pulse;
    float alpha = clamp(glow * smoothstep(1.0, 0.25, r), 0.0, 1.0);

    gl_FragColor = vec4(uColor * (1.2 + uFlash * 0.9) * glow, alpha);
    #include <colorspace_fragment>
  }
`;

const createFacetedStarGeometry = () => {
  const outerRadius = 1.48;
  const innerRadius = 0.62;
  const depth = 0.44;
  const ring: Array<[number, number]> = [];

  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = (i / 10) * Math.PI * 2 + Math.PI / 2;
    ring.push([Math.cos(angle) * r, Math.sin(angle) * r]);
  }

  const positions: number[] = [];
  const frontApex: [number, number, number] = [0, 0, depth];
  const backApex: [number, number, number] = [0, 0, -depth];

  const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  for (let i = 0; i < 10; i += 1) {
    const cur = ring[i];
    const next = ring[(i + 1) % 10];
    pushTri(frontApex, [cur[0], cur[1], 0], [next[0], next[1], 0]);
    pushTri(backApex, [next[0], next[1], 0], [cur[0], cur[1], 0]);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
};

export default function CrystalTopStar({
  sceneState,
  color,
  accentColor,
  starPosRef,
  starFlashRef,
  audioEnergyRef,
}: {
  sceneState: SceneState;
  color: string;
  accentColor: string;
  starPosRef: MutableRefObject<THREE.Vector3>;
  starFlashRef: MutableRefObject<number>;
  audioEnergyRef: MutableRefObject<number>;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const starMeshRef = useRef<THREE.Mesh>(null);
  const flareMeshRef = useRef<THREE.Mesh>(null);
  const chaosPos = useMemo(() => new THREE.Vector3(0, TREE_DIMENSIONS.height / 2 + 2.6, 0), []);
  const targetVec = useMemo(() => new THREE.Vector3(), []);

  const geometry = useMemo(createFacetedStarGeometry, []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const flareUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uFlash: { value: 0 },
      uAudioEnergy: { value: 0 },
      uColor: { value: new THREE.Color() },
    }),
    [],
  );

  useEffect(() => {
    flareUniforms.uColor.value.set(accentColor);
  }, [accentColor, flareUniforms]);

  useFrame((state, delta) => {
    if (!groupRef.current) return;
    const t = state.clock.elapsedTime;

    if (sceneState === 'CHAOS') {
      targetVec.copy(chaosPos);
      targetVec.y += Math.sin(t * 1.1) * 0.6;
      groupRef.current.position.lerp(targetVec, Math.min(1, delta * 2.5));
    } else {
      groupRef.current.position.copy(starPosRef.current);
    }

    if (starMeshRef.current) {
      starMeshRef.current.rotation.y += delta * 0.9;
      const scale = 1 + starFlashRef.current * 0.25 + audioEnergyRef.current * 0.1;
      starMeshRef.current.scale.setScalar(scale);
    }

    if (flareMeshRef.current) {
      flareMeshRef.current.quaternion.copy(state.camera.quaternion);
      const flareScale = 6.2 + starFlashRef.current * 3.8 + audioEnergyRef.current * 1.1;
      flareMeshRef.current.scale.setScalar(flareScale);
    }

    flareUniforms.uTime.value = t;
    flareUniforms.uFlash.value = starFlashRef.current;
    flareUniforms.uAudioEnergy.value = audioEnergyRef.current;
  });

  return (
    <group ref={groupRef}>
      <mesh ref={starMeshRef} geometry={geometry}>
        <meshStandardMaterial
          color={color}
          emissive={accentColor}
          emissiveIntensity={0.65}
          metalness={0.86}
          roughness={0.14}
          flatShading
        />
      </mesh>
      <mesh ref={flareMeshRef} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <shaderMaterial
          uniforms={flareUniforms}
          vertexShader={flareVertexShader}
          fragmentShader={flareFragmentShader}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
