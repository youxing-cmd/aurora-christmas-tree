import { useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { TREE_DIMENSIONS } from '../config/kitConfig';
import type { ScenePalette } from '../sceneSettings';
import type { PhotoEntry, SceneState } from '../types/tree';

const polaroidVertexShader = `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const polaroidFragmentShader = `
  uniform sampler2D uTexture;
  uniform vec3 uBorderColor;
  uniform float uImageAspect;
  uniform float uHighlight;
  varying vec2 vUv;

  void main() {
    vec2 uv = vUv;
    if (!gl_FrontFacing) uv.x = 1.0 - uv.x;
    vec2 photoUv = vec2(
      (uv.x - 0.083333) / 0.833333,
      (uv.y - 0.266667) / 0.666667
    );
    float inside = step(0.0, photoUv.x)
      * step(photoUv.x, 1.0)
      * step(0.0, photoUv.y)
      * step(photoUv.y, 1.0);

    vec2 coverUv = photoUv;
    if (uImageAspect > 1.0) {
      coverUv.x = (photoUv.x - 0.5) / uImageAspect + 0.5;
    } else if (uImageAspect > 0.0) {
      coverUv.y = (photoUv.y - 0.5) * uImageAspect + 0.5;
    }

    vec3 photo = texture2D(uTexture, clamp(coverUv, 0.0, 1.0)).rgb;
    float edgeDist = length(photoUv - 0.5);
    float photoVignette = 1.0 - smoothstep(0.36, 0.72, edgeDist) * 0.16;
    vec3 borderShade = uBorderColor * (0.64 + uHighlight * 0.42);
    vec3 color = mix(borderShade, photo * (0.86 + uHighlight * 0.34) * photoVignette, inside);
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

const getTextureAspect = (texture: THREE.Texture) => {
  const img = texture.image as
    | { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number }
    | undefined;
  const w = img?.naturalWidth || img?.width || 1;
  const h = img?.naturalHeight || img?.height || 1;
  return h > 0 ? w / h : 1;
};

const PolaroidMesh = ({
  index,
  texture,
  borderColor,
  geometry,
  hoveredSlotRef,
  onHoverChange,
  onSelect,
}: {
  index: number;
  texture: THREE.Texture;
  borderColor: string;
  geometry: THREE.PlaneGeometry;
  hoveredSlotRef: MutableRefObject<number | null>;
  onHoverChange: (index: number | null) => void;
  onSelect: () => void;
}) => {
  const uniforms = useMemo(
    () => ({
      uTexture: { value: texture },
      uBorderColor: { value: new THREE.Color(borderColor) },
      uImageAspect: { value: getTextureAspect(texture) },
      uHighlight: { value: 0 },
    }),
    [texture, borderColor],
  );

  useEffect(() => {
    uniforms.uImageAspect.value = getTextureAspect(texture);
  }, [texture, uniforms]);

  useFrame((_, delta) => {
    const targetHighlight = hoveredSlotRef.current === index ? 1 : 0;
    uniforms.uHighlight.value +=
      (targetHighlight - uniforms.uHighlight.value) * Math.min(1, delta * 12);
  });

  return (
    <mesh
      geometry={geometry}
      position={[0, -0.15, 0]}
      onPointerOver={(event) => {
        event.stopPropagation();
        onHoverChange(index);
      }}
      onPointerOut={(event) => {
        event.stopPropagation();
        if (hoveredSlotRef.current === index) onHoverChange(null);
      }}
      onClick={(event) => {
        if (event.delta > 6) return;
        event.stopPropagation();
        onSelect();
      }}
    >
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={polaroidVertexShader}
        fragmentShader={polaroidFragmentShader}
        side={THREE.DoubleSide}
        toneMapped={false}
      />
    </mesh>
  );
};

export default function PolaroidOrnaments({
  state,
  photoEntries,
  count,
  palette,
  revealRef,
  onSelectPhoto,
  nearestSourceIndexRef,
}: {
  state: SceneState;
  photoEntries: PhotoEntry[];
  count: number;
  palette: ScenePalette;
  revealRef: MutableRefObject<number>;
  onSelectPhoto: (sourceIndex: number) => void;
  nearestSourceIndexRef: MutableRefObject<number>;
}) {
  const sampledItems = useMemo(() => {
    if (photoEntries.length === 0) return [];
    const maxTextures = Math.min(64, photoEntries.length);
    const step = photoEntries.length / maxTextures;
    return Array.from({ length: maxTextures }, (_, index) => {
      const sourceIndex = Math.min(photoEntries.length - 1, Math.floor(index * step));
      return {
        sourceIndex,
        thumbUrl: photoEntries[sourceIndex].thumbUrl,
      };
    });
  }, [photoEntries]);

  const thumbSources = useMemo(() => sampledItems.map((item) => item.thumbUrl), [sampledItems]);
  const textures = useTexture(thumbSources);
  const groupRef = useRef<THREE.Group>(null);
  const { camera } = useThree();
  const hoveredSlotRef = useRef<number | null>(null);
  const worldScratch = useMemo(() => new THREE.Vector3(), []);
  const ndcScratch = useMemo(() => new THREE.Vector3(), []);
  const geometry = useMemo(() => new THREE.PlaneGeometry(1.12, 1.4), []);

  useEffect(() => () => geometry.dispose(), [geometry]);

  useEffect(
    () => () => {
      document.body.style.cursor = '';
    },
    [],
  );

  const handleHoverChange = (slotIndex: number | null) => {
    hoveredSlotRef.current = slotIndex;
    document.body.style.cursor = slotIndex !== null ? 'pointer' : '';
  };

  const fallbackTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext('2d');
    if (context) {
      const gradient = context.createLinearGradient(0, 0, 256, 256);
      gradient.addColorStop(0, '#0f2744');
      gradient.addColorStop(1, '#040a16');
      context.fillStyle = gradient;
      context.fillRect(0, 0, 256, 256);
      context.strokeStyle = '#d8f1ff';
      context.lineWidth = 8;
      context.strokeRect(28, 28, 200, 200);
      context.fillStyle = '#e8f6ff';
      context.font = '28px serif';
      context.textAlign = 'center';
      context.fillText('回忆', 128, 140);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }, []);

  useEffect(() => () => fallbackTexture.dispose(), [fallbackTexture]);

  const textureList = useMemo(
    () => (textures.length > 0 ? textures : [fallbackTexture]),
    [textures, fallbackTexture],
  );

  const data = useMemo(
    () =>
      new Array(count).fill(0).map((_, index) => {
        const ringBand = index % 3;
        const galleryRadius = 9.2 + ringBand * 4.2 + Math.random() * 1.8;
        const galleryAngle = (index / count) * Math.PI * 2 + ringBand * 0.45;
        const galleryY = -6.8 + ((index * 0.6180339) % 1) * 18.2;
        const chaosPos = new THREE.Vector3(
          galleryRadius * Math.cos(galleryAngle),
          galleryY,
          galleryRadius * Math.sin(galleryAngle),
        );
        const { height, radius } = TREE_DIMENSIONS;
        const normY = 0.08 + ((index + 0.5) / count) * 0.82;
        const y = normY * height - height / 2;
        const currentRadius = radius * (1 - normY * 0.94) + 0.45;
        // Golden angle spiral prevents clumping and keeps spiral light ribbon clearly visible
        const theta = (index * 2.39996) % (Math.PI * 2);
        const targetPos = new THREE.Vector3(
          currentRadius * Math.cos(theta),
          y,
          currentRadius * Math.sin(theta),
        );
        const baseScale = 0.68 + Math.random() * 0.34;
        const sampled = sampledItems.length > 0 ? sampledItems[index % sampledItems.length] : null;

        return {
          chaosPos,
          targetPos,
          normY,
          scale: baseScale,
          weight: 0.85 + Math.random() * 1.1,
          borderColor:
            palette.borders[Math.floor(Math.random() * palette.borders.length)],
          currentPos: targetPos.clone(),
          chaosRotation: new THREE.Euler(
            Math.random() * Math.PI,
            Math.random() * Math.PI,
            Math.random() * Math.PI,
          ),
          rotationSpeed: {
            x: (Math.random() - 0.5) * 1,
            y: (Math.random() - 0.5) * 1,
            z: (Math.random() - 0.5) * 1,
          },
          wobbleOffset: Math.random() * 10,
          wobbleSpeed: 0.5 + Math.random() * 0.5,
          sourceIndex: sampled ? sampled.sourceIndex : 0,
          textureIndex: sampled ? index % textureList.length : 0,
        };
      }),
    [count, palette, sampledItems, textureList.length],
  );

  useFrame((stateObj, delta) => {
    if (!groupRef.current) return;
    const isFormed = state === 'FORMED';
    const reveal = revealRef.current;
    const time = stateObj.clock.elapsedTime;
    let bestDistance = Infinity;
    let bestSourceIndex = nearestSourceIndexRef.current;

    groupRef.current.children.forEach((group, index) => {
      const item = data[index];
      const target = isFormed ? item.targetPos : item.chaosPos;
      const alpha = 1 - Math.exp(-delta * (isFormed ? 2.4 * item.weight : 1.15));
      item.currentPos.lerp(target, alpha);
      group.position.copy(item.currentPos);

      // Reveal Polaroids gently near the end of the opening sequence so the spiral draw shines first
      const revealGate = isFormed
        ? THREE.MathUtils.smoothstep(reveal, Math.max(0.72, item.normY * 0.85), 0.99)
        : 1;
      const chaosScale = isFormed ? 1 : 1.42;
      const targetScale =
        item.scale * chaosScale * (hoveredSlotRef.current === index ? 1.28 : 1) * revealGate;
      const nextScale = group.scale.x + (targetScale - group.scale.x) * Math.min(1, delta * 10);
      group.scale.setScalar(Math.max(0.001, nextScale));
      group.visible = nextScale > 0.02;

      if (isFormed) {
        group.lookAt(group.position.x * 2, group.position.y + 0.5, group.position.z * 2);
        group.rotation.x += Math.sin(time * item.wobbleSpeed + item.wobbleOffset) * 0.05;
        group.rotation.z += Math.cos(time * item.wobbleSpeed * 0.8 + item.wobbleOffset) * 0.05;
      } else {
        // Face softly outward/front in exploded gallery mode while gently wobbling
        group.lookAt(group.position.x * 2, group.position.y + 0.2, group.position.z * 2);
        group.rotation.y += Math.sin(time * 0.6 + item.wobbleOffset) * 0.32;
        group.rotation.z += Math.cos(time * 0.5 + item.wobbleOffset) * 0.14;
      }

      group.getWorldPosition(worldScratch);
      ndcScratch.copy(worldScratch).project(camera);
      const isFront =
        ndcScratch.z > -1 &&
        ndcScratch.z < 1 &&
        worldScratch.dot(camera.position) > 0;
      if (isFront) {
        const distSq = ndcScratch.x * ndcScratch.x + ndcScratch.y * ndcScratch.y + ndcScratch.z * 0.25;
        if (distSq < bestDistance) {
          bestDistance = distSq;
          bestSourceIndex = item.sourceIndex;
        }
      }
    });

    nearestSourceIndexRef.current = bestSourceIndex;
  });

  return (
    <group ref={groupRef}>
      {data.map((item, index) => (
        <group
          key={index}
          scale={[0.001, 0.001, 0.001]}
          rotation={state === 'CHAOS' ? item.chaosRotation : [0, 0, 0]}
        >
          <PolaroidMesh
            index={index}
            texture={textureList[item.textureIndex % textureList.length]}
            borderColor={item.borderColor}
            geometry={geometry}
            hoveredSlotRef={hoveredSlotRef}
            onHoverChange={handleHoverChange}
            onSelect={() => onSelectPhoto(item.sourceIndex)}
          />
        </group>
      ))}
    </group>
  );
}
