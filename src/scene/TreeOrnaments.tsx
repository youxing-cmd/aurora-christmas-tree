import { useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { TREE_DIMENSIONS } from '../config/kitConfig';
import type { ScenePalette } from '../sceneSettings';
import type { SceneState } from '../types/tree';
import { sampleChaosGalaxyPoint } from './treeMath';

type OrnamentPlacement = {
  chaosPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  currentPos: THREE.Vector3;
  normY: number;
  scale: number;
  chaosScaleMult: number;
  currentScale: number;
  phase: number;
  spinSpeed: number;
  color: string;
};

const createBellWireGeometry = () => {
  const pts: number[] = [];
  const profile: Array<[number, number]> = [
    [0.0, 0.56],
    [0.14, 0.54],
    [0.24, 0.4],
    [0.28, 0.14],
    [0.34, -0.18],
    [0.44, -0.38],
    [0.48, -0.46],
  ];
  const ribs = 8;
  for (let r = 0; r < ribs; r += 1) {
    const angle = (r / ribs) * Math.PI * 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (let s = 0; s < profile.length - 1; s += 1) {
      const [r0, y0] = profile[s];
      const [r1, y1] = profile[s + 1];
      pts.push(r0 * cos, y0, r0 * sin, r1 * cos, y1, r1 * sin);
    }
  }
  const ringIndices = [2, 4, 6];
  const ringSegs = 16;
  for (const idx of ringIndices) {
    const [rad, y] = profile[idx];
    for (let s = 0; s < ringSegs; s += 1) {
      const a0 = (s / ringSegs) * Math.PI * 2;
      const a1 = ((s + 1) / ringSegs) * Math.PI * 2;
      pts.push(
        rad * Math.cos(a0),
        y,
        rad * Math.sin(a0),
        rad * Math.cos(a1),
        y,
        rad * Math.sin(a1),
      );
    }
  }
  pts.push(0, -0.46, 0, 0, -0.58, 0);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return geometry;
};

const createSnowflakeWireGeometry = () => {
  const pts: number[] = [];
  for (let k = 0; k < 6; k += 1) {
    const angle = (k * Math.PI) / 3;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const len = 0.56;
    pts.push(0, 0, 0, cos * len, sin * len, 0);
    for (const d of [0.24, 0.4]) {
      const bx = cos * d;
      const by = sin * d;
      const arm = d * 0.42;
      for (const sign of [-1, 1]) {
        const bAngle = angle + sign * (Math.PI / 3);
        pts.push(bx, by, 0, bx + Math.cos(bAngle) * arm, by + Math.sin(bAngle) * arm, 0);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return geometry;
};

const sampleOuterPlacements = (
  count: number,
  colors: string[],
  scaleRange: [number, number],
  chaosScaleMult: number,
  seedOffset: number,
  normYRange: [number, number] = [0.08, 0.92],
  radiusBias = 0.42,
): OrnamentPlacement[] => {
  const { height, radius } = TREE_DIMENSIONS;
  return Array.from({ length: count }, (_, i) => {
    const normY = normYRange[0] + ((i + 0.35) / count) * (normYRange[1] - normYRange[0]);
    const y = normY * height - height / 2;
    const r = radius * (1 - normY * 0.94) + radiusBias;
    const theta = (i * 2.39996 + seedOffset) % (Math.PI * 2);
    const targetPos = new THREE.Vector3(r * Math.cos(theta), y, r * Math.sin(theta));
    const chaosPos = sampleChaosGalaxyPoint(5.2, 22.8, -8.5, 14.8);
    const scale = scaleRange[0] + Math.random() * (scaleRange[1] - scaleRange[0]);
    return {
      chaosPos,
      targetPos,
      currentPos: targetPos.clone(),
      normY,
      scale,
      chaosScaleMult,
      currentScale: 0.001,
      phase: Math.random() * Math.PI * 2,
      spinSpeed: (Math.random() - 0.5) * 1.1,
      color: colors[i % colors.length],
    };
  });
};

const applyInstanceColors = (mesh: THREE.InstancedMesh | null, items: OrnamentPlacement[]) => {
  if (!mesh) return;
  const tmpColor = new THREE.Color();
  items.forEach((item, index) => {
    tmpColor.set(item.color);
    mesh.setColorAt(index, tmpColor);
  });
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
};

export default function TreeOrnaments({
  sceneState,
  palette,
  revealRef,
}: {
  sceneState: SceneState;
  palette: ScenePalette;
  revealRef: MutableRefObject<number>;
}) {
  const baublesMeshRef = useRef<THREE.InstancedMesh>(null);
  const crystalsMeshRef = useRef<THREE.InstancedMesh>(null);
  const giftsMeshRef = useRef<THREE.InstancedMesh>(null);
  const bellsGroupRef = useRef<THREE.Group>(null);
  const flakesGroupRef = useRef<THREE.Group>(null);
  const scratchObj = useMemo(() => new THREE.Object3D(), []);
  const orbitVec = useMemo(() => new THREE.Vector3(), []);

  const sphereGeo = useMemo(() => new THREE.SphereGeometry(0.32, 12, 12), []);
  const crystalGeo = useMemo(() => new THREE.OctahedronGeometry(0.36, 0), []);
  const giftGeo = useMemo(() => new THREE.BoxGeometry(0.54, 0.48, 0.54), []);
  const bellGeo = useMemo(createBellWireGeometry, []);
  const flakeGeo = useMemo(createSnowflakeWireGeometry, []);

  useEffect(
    () => () => {
      sphereGeo.dispose();
      crystalGeo.dispose();
      giftGeo.dispose();
      bellGeo.dispose();
      flakeGeo.dispose();
    },
    [sphereGeo, crystalGeo, giftGeo, bellGeo, flakeGeo],
  );

  const baubles = useMemo(
    () => sampleOuterPlacements(34, palette.baubleColors, [0.76, 1.14], 1.38, 0.4),
    [palette.baubleColors],
  );
  const crystals = useMemo(
    () =>
      sampleOuterPlacements(
        26,
        [palette.silver, palette.auroraPrimary, palette.auroraSecondary, palette.accent],
        [0.48, 0.72],
        1.75,
        1.1,
      ),
    [palette.silver, palette.auroraPrimary, palette.auroraSecondary, palette.accent],
  );
  const gifts = useMemo(
    () =>
      sampleOuterPlacements(18, palette.giftColors, [0.46, 0.68], 1.65, 2.5, [0.06, 0.58], 0.25),
    [palette.giftColors],
  );
  const bells = useMemo(
    () => sampleOuterPlacements(12, [palette.gold], [1.0, 1.24], 1.38, 1.7),
    [palette.gold],
  );
  const flakes = useMemo(
    () => sampleOuterPlacements(14, [palette.silver], [0.85, 1.15], 1.42, 3.1),
    [palette.silver],
  );

  useEffect(() => {
    applyInstanceColors(baublesMeshRef.current, baubles);
  }, [baubles]);

  useEffect(() => {
    applyInstanceColors(crystalsMeshRef.current, crystals);
  }, [crystals]);

  useEffect(() => {
    applyInstanceColors(giftsMeshRef.current, gifts);
  }, [gifts]);

  useFrame((state, delta) => {
    const isFormed = sceneState === 'FORMED';
    const reveal = revealRef.current;
    const t = state.clock.elapsedTime;
    const moveAlpha = 1 - Math.exp(-delta * (isFormed ? 3.2 : 1.55));
    const scaleAlpha = Math.min(1, delta * 9);
    const orbitSin = Math.sin(t * 0.14);
    const orbitCos = Math.cos(t * 0.14);

    const updateInstanced = (
      mesh: THREE.InstancedMesh | null,
      items: OrnamentPlacement[],
      tumble: boolean,
    ) => {
      if (!mesh) return;
      for (let idx = 0; idx < items.length; idx += 1) {
        const item = items[idx];
        if (isFormed) {
          orbitVec.copy(item.targetPos);
        } else {
          orbitVec.set(
            item.chaosPos.x * orbitCos - item.chaosPos.z * orbitSin,
            item.chaosPos.y + Math.sin(t * 1.1 + item.phase) * 0.35,
            item.chaosPos.x * orbitSin + item.chaosPos.z * orbitCos,
          );
        }
        item.currentPos.lerp(orbitVec, moveAlpha);

        const revealed = isFormed
          ? THREE.MathUtils.smoothstep(reveal, item.normY - 0.08, item.normY + 0.04)
          : 1;
        const targetScale = item.scale * (isFormed ? 1 : item.chaosScaleMult) * revealed;
        item.currentScale += (targetScale - item.currentScale) * scaleAlpha;

        scratchObj.position.copy(item.currentPos);
        scratchObj.scale.setScalar(item.currentScale > 0.01 ? item.currentScale : 0.0001);
        if (tumble && !isFormed) {
          scratchObj.rotation.set(
            t * item.spinSpeed + item.phase,
            t * 0.7 + item.phase,
            t * 0.45,
          );
        } else if (tumble) {
          scratchObj.rotation.set(0, t * 0.4 + item.phase, 0);
        } else {
          scratchObj.rotation.set(0, 0, 0);
        }
        scratchObj.updateMatrix();
        mesh.setMatrixAt(idx, scratchObj.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };

    const updateWireGroup = (
      group: THREE.Group | null,
      items: OrnamentPlacement[],
      spin: boolean,
    ) => {
      if (!group) return;
      group.children.forEach((child, idx) => {
        const item = items[idx];
        if (isFormed) {
          orbitVec.copy(item.targetPos);
        } else {
          orbitVec.set(
            item.chaosPos.x * orbitCos - item.chaosPos.z * orbitSin,
            item.chaosPos.y + Math.sin(t * 1.0 + item.phase) * 0.32,
            item.chaosPos.x * orbitSin + item.chaosPos.z * orbitCos,
          );
        }
        item.currentPos.lerp(orbitVec, moveAlpha);
        child.position.copy(item.currentPos);

        const revealed = isFormed
          ? THREE.MathUtils.smoothstep(reveal, item.normY - 0.08, item.normY + 0.04)
          : 1;
        const targetScale = item.scale * (isFormed ? 1 : item.chaosScaleMult) * revealed;
        item.currentScale += (targetScale - item.currentScale) * scaleAlpha;
        child.scale.setScalar(Math.max(0.001, item.currentScale));
        child.visible = item.currentScale > 0.02;

        if (spin) {
          child.rotation.y = t * 0.65 + item.phase;
          child.rotation.z = Math.sin(t * 0.9 + item.phase) * 0.16;
        } else {
          child.rotation.z = Math.sin(t * 1.4 + item.phase) * 0.12;
        }
      });
    };

    updateInstanced(baublesMeshRef.current, baubles, false);
    updateInstanced(crystalsMeshRef.current, crystals, true);
    updateInstanced(giftsMeshRef.current, gifts, true);
    updateWireGroup(bellsGroupRef.current, bells, false);
    updateWireGroup(flakesGroupRef.current, flakes, true);
  });

  return (
    <>
      <instancedMesh ref={baublesMeshRef} args={[sphereGeo, undefined, baubles.length]} frustumCulled={false}>
        <meshStandardMaterial color="#ffffff" metalness={0.86} roughness={0.18} />
      </instancedMesh>
      <instancedMesh ref={crystalsMeshRef} args={[crystalGeo, undefined, crystals.length]} frustumCulled={false}>
        <meshStandardMaterial
          color="#ffffff"
          metalness={0.45}
          roughness={0.12}
          emissive={palette.accent}
          emissiveIntensity={0.42}
        />
      </instancedMesh>
      <instancedMesh ref={giftsMeshRef} args={[giftGeo, undefined, gifts.length]} frustumCulled={false}>
        <meshStandardMaterial color="#ffffff" metalness={0.4} roughness={0.28} />
      </instancedMesh>
      <group ref={bellsGroupRef}>
        {bells.map((item, idx) => (
          <lineSegments key={idx} geometry={bellGeo}>
            <lineBasicMaterial color={item.color} transparent opacity={0.92} />
          </lineSegments>
        ))}
      </group>
      <group ref={flakesGroupRef}>
        {flakes.map((item, idx) => (
          <lineSegments key={idx} geometry={flakeGeo}>
            <lineBasicMaterial color={item.color} transparent opacity={0.88} />
          </lineSegments>
        ))}
      </group>
    </>
  );
}
