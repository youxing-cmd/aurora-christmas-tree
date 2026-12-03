import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

const seededNoise = (seed: number) => {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

export default function SnowMountains({
  color,
  emissiveColor,
}: {
  color: string;
  emissiveColor: string;
}) {
  const geometry = useMemo(() => {
    const segments = 88;
    const innerRadius = 96;
    const midRadius = 114;
    const outerRadius = 136;
    const baseY = -15.9;
    const positions: number[] = [];

    const pushTriangle = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
      positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    };

    const ridgePoints: Array<[number, number, number]> = [];
    const valleyPoints: Array<[number, number, number]> = [];
    const backPoints: Array<[number, number, number]> = [];

    for (let i = 0; i <= segments; i += 1) {
      const t = i / segments;
      const angle = t * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);

      const n1 = seededNoise(i * 1.37);
      const n2 = seededNoise(i * 3.91 + 7);
      // Create jagged asymmetric icy peaks with lower calm passes directly behind tree center
      const horizonClear = 0.55 + 0.45 * Math.abs(Math.sin(angle * 2.0 + 0.4));
      const peakHeight = (2.2 + n1 * 9.5 + (i % 3 === 0 ? n2 * 6.5 : 0)) * horizonClear;
      const radiusJitter = (n2 - 0.5) * 8;

      valleyPoints.push([
        (innerRadius + radiusJitter * 0.4) * cos,
        baseY,
        (innerRadius + radiusJitter * 0.4) * sin,
      ]);
      ridgePoints.push([
        (midRadius + radiusJitter) * cos,
        baseY + peakHeight,
        (midRadius + radiusJitter) * sin,
      ]);
      backPoints.push([outerRadius * cos, baseY - 0.6, outerRadius * sin]);
    }

    for (let i = 0; i < segments; i += 1) {
      const v0 = valleyPoints[i];
      const v1 = valleyPoints[i + 1];
      const r0 = ridgePoints[i];
      const r1 = ridgePoints[i + 1];
      const b0 = backPoints[i];
      const b1 = backPoints[i + 1];

      // Inner low-poly slope facing the lake and camera
      pushTriangle(v0, r0, v1);
      pushTriangle(v1, r0, r1);
      // Back slope dropping into horizon sky
      pushTriangle(r0, b0, r1);
      pushTriangle(r1, b0, b1);
    }

    const buffer = new THREE.BufferGeometry();
    buffer.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    buffer.computeVertexNormals();
    return buffer;
  }, []);

  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh geometry={geometry} frustumCulled={false}>
      <meshStandardMaterial
        color={color}
        emissive={emissiveColor}
        emissiveIntensity={0.45}
        roughness={0.86}
        metalness={0.14}
        flatShading
      />
    </mesh>
  );
}
