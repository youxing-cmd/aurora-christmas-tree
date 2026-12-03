import { Suspense, useEffect, useMemo, useRef } from 'react';
import type { ComponentRef, MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  Environment,
  Lightformer,
  OrbitControls,
  PerformanceMonitor,
  PerspectiveCamera,
  Stars,
} from '@react-three/drei';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import { TREE_DIMENSIONS } from '../config/kitConfig';
import { QUALITY_DPR } from '../sceneSettings';
import type { Dpr, SceneCounts, ScenePalette, SceneSettings } from '../sceneSettings';
import type { HandMotionInput, PhotoEntry, SceneState } from '../types/tree';
import AuroraBackdrop from './AuroraBackdrop';
import CrystalTopStar from './CrystalTopStar';
import IceLakeGround from './IceLakeGround';
import ParticleDecorations from './ParticleDecorations';
import PolaroidOrnaments from './PolaroidOrnaments';
import Snowfall from './Snowfall';
import SnowMountains from './SnowMountains';
import SpiralRibbon from './SpiralRibbon';
import TreeFoliage from './TreeFoliage';
import TreeOrnaments from './TreeOrnaments';
import { getHelixPoint } from './treeMath';

const cubicInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 0.5 * Math.pow(2 * t - 2, 3) + 1;

export default function TreeExperience({
  sceneState,
  openingReplayKey,
  skipOpening,
  handMotionRef,
  capturePendingRef,
  photoEntries,
  settings,
  palette,
  counts,
  tourActive,
  nearestSourceIndexRef,
  audioEnergyRef,
  onSampleBeat,
  onOpeningTitleChange,
  onSelectPhoto,
  onDprChange,
}: {
  sceneState: SceneState;
  openingReplayKey: number;
  skipOpening: boolean;
  handMotionRef: MutableRefObject<HandMotionInput>;
  capturePendingRef: MutableRefObject<((dataUrl: string) => void) | null>;
  photoEntries: PhotoEntry[];
  settings: SceneSettings;
  palette: ScenePalette;
  counts: SceneCounts;
  tourActive: boolean;
  nearestSourceIndexRef: MutableRefObject<number>;
  audioEnergyRef: MutableRefObject<number>;
  onSampleBeat: (delta: number) => number;
  onOpeningTitleChange: (visible: boolean) => void;
  onSelectPhoto: (sourceIndex: number) => void;
  onDprChange: (dpr: Dpr) => void;
}) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const targetDpr = QUALITY_DPR[settings.quality];

  const openingElapsedRef = useRef(skipOpening ? 10 : 0);
  const titleShownRef = useRef(skipOpening);
  const revealRef = useRef(skipOpening ? 1 : 0);
  const ribbonDrawRef = useRef(skipOpening ? 1 : 0);
  const rippleExpandRef = useRef(skipOpening ? 1 : 0);
  const starFlashRef = useRef(0);
  const starGlowRef = useRef(1);
  const starPosRef = useRef(new THREE.Vector3(0, -5.2, 4.4));

  const apexStarPos = useMemo(
    () => new THREE.Vector3(0, TREE_DIMENSIONS.height / 2 + 1.45, 0),
    [],
  );
  const hoverStartPos = useMemo(() => new THREE.Vector3(0, -5.4, 4.6), []);
  const helixStartPos = useMemo(() => getHelixPoint(0), []);
  const scratchStarPos = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    if (skipOpening) {
      openingElapsedRef.current = 10;
      revealRef.current = 1;
      ribbonDrawRef.current = 1;
      rippleExpandRef.current = 1;
      starFlashRef.current = 0;
      starPosRef.current.copy(apexStarPos);
      titleShownRef.current = true;
      onOpeningTitleChange(true);
      return;
    }

    openingElapsedRef.current = 0;
    revealRef.current = 0;
    ribbonDrawRef.current = 0;
    rippleExpandRef.current = 0;
    starFlashRef.current = 0;
    starGlowRef.current = 1;
    starPosRef.current.copy(hoverStartPos);
    titleShownRef.current = false;
    onOpeningTitleChange(false);

    if (controlsRef.current) {
      controlsRef.current.setAzimuthalAngle(0);
      controlsRef.current.setPolarAngle(Math.PI / 2);
      controlsRef.current.update();
    }
  }, [openingReplayKey, skipOpening, apexStarPos, hoverStartPos, onOpeningTitleChange]);

  useFrame((state, delta) => {
    onSampleBeat(delta);
    const cappedDelta = Math.min(0.05, delta);

    // 4-Stage Opening Choreography (~6.0s total)
    if (sceneState === 'FORMED' && openingElapsedRef.current < 6.4) {
      openingElapsedRef.current += cappedDelta;
      const t = openingElapsedRef.current;

      if (t < 1.15) {
        // Stage 1: Crystal star hovers low over its lake reflection as ripples spread
        const s1 = Math.min(1, t / 1.15);
        rippleExpandRef.current = THREE.MathUtils.smoothstep(t, 0.12, 1.15) * 0.7;
        revealRef.current = 0;
        ribbonDrawRef.current = 0;
        starFlashRef.current = 0;
        starGlowRef.current = 0.8 + 0.35 * Math.sin(state.clock.elapsedTime * 3);
        const approach = THREE.MathUtils.smoothstep(s1, 0.62, 1.0);
        starPosRef.current.copy(hoverStartPos).lerp(helixStartPos, approach);
        starPosRef.current.y += Math.sin(t * 2.2) * 0.28 * (1 - approach);
      } else if (t < 4.55) {
        // Stage 2: Star climbs the continuous spiral helix, igniting tree layers bottom-to-top
        const tSpiral = cubicInOut(Math.min(1, (t - 1.15) / 3.4));
        scratchStarPos.copy(getHelixPoint(tSpiral));
        starPosRef.current.copy(scratchStarPos);
        ribbonDrawRef.current = tSpiral;
        revealRef.current = tSpiral;
        rippleExpandRef.current = 0.7 + tSpiral * 0.3;
        starFlashRef.current = 0.32;
        starGlowRef.current = 1.0 - tSpiral * 0.45;
      } else if (t < 5.75) {
        // Stage 3: Star crowns apex and bursts with diffraction rays
        const s3 = (t - 4.55) / 1.2;
        starPosRef.current.lerp(apexStarPos, Math.min(1, cappedDelta * 14));
        ribbonDrawRef.current = 1;
        revealRef.current = 1;
        rippleExpandRef.current = 1;
        starFlashRef.current = Math.sin(Math.min(1, s3) * Math.PI) * 1.15;
        starGlowRef.current = 0.55;
      } else {
        // Stage 4: Settle & display Merry Christmas foreground script
        starPosRef.current.copy(apexStarPos);
        ribbonDrawRef.current = 1;
        revealRef.current = 1;
        rippleExpandRef.current = 1;
        starFlashRef.current = 0;
        starGlowRef.current = 0.55;
      }

      if (t >= 5.25 && !titleShownRef.current) {
        titleShownRef.current = true;
        onOpeningTitleChange(true);
      }
    } else if (sceneState === 'FORMED') {
      starPosRef.current.copy(apexStarPos);
      ribbonDrawRef.current = 1;
      revealRef.current = 1;
      rippleExpandRef.current = 1;
      starFlashRef.current = 0;
      starGlowRef.current = 0.55;
    } else {
      if (titleShownRef.current) {
        titleShownRef.current = false;
        onOpeningTitleChange(false);
      }
    }

    if (!controlsRef.current) return;

    // Direct orbital hand-direction steering + swipe inertia + gentle auto-rotate
    const motion = handMotionRef.current;
    let deltaAngle = 0;

    if (motion.handVisible || Math.abs(motion.pendingDeltaAzimuth) > 0.0001) {
      const step = motion.pendingDeltaAzimuth * Math.min(1, delta * 18);
      motion.pendingDeltaAzimuth -= step;
      deltaAngle += step + (motion.inertiaSpeed + motion.edgeHoldSpeed) * delta * 60;

      if (!motion.handVisible) {
        motion.inertiaSpeed *= Math.exp(-delta * 2.2);
        if (Math.abs(motion.inertiaSpeed) < 0.0006) motion.inertiaSpeed = 0;
      }

      if (motion.handVisible && motion.pitchTarget !== null) {
        const currentPolar = controlsRef.current.getPolarAngle();
        const nextPolar = THREE.MathUtils.damp(currentPolar, motion.pitchTarget, 4.5, delta);
        controlsRef.current.setPolarAngle(nextPolar);
      }
    } else if (Math.abs(motion.inertiaSpeed) > 0.0006) {
      deltaAngle += motion.inertiaSpeed * delta * 60;
      motion.inertiaSpeed *= Math.exp(-delta * 2.2);
    } else if (
      openingElapsedRef.current >= 4.6 &&
      (settings.autoRotate || tourActive)
    ) {
      const autoSpeed = tourActive
        ? 0.009
        : settings.rotationSpeed * (sceneState === 'CHAOS' ? 0.0095 : 0.014);
      deltaAngle += autoSpeed * delta * 60;
    }

    if (deltaAngle !== 0) {
      controlsRef.current.setAzimuthalAngle(controlsRef.current.getAzimuthalAngle() + deltaAngle);
    }
    controlsRef.current.update();
  });

  // Run after EffectComposer (priority 1) so screenshots capture postprocessed Bloom without preserveDrawingBuffer
  useFrame(({ gl }) => {
    const callback = capturePendingRef.current;
    if (callback) {
      capturePendingRef.current = null;
      callback(gl.domElement.toDataURL('image/png'));
    }
  }, 2);

  return (
    <>
      <PerspectiveCamera makeDefault position={[0, -1.5, 56]} fov={46} />
      <OrbitControls
        ref={controlsRef}
        target={[0, -1.5, 0]}
        enablePan={false}
        enableZoom
        minDistance={28}
        maxDistance={105}
        minPolarAngle={0.92}
        maxPolarAngle={Math.PI * 0.535}
      />
      <PerformanceMonitor
        flipflops={3}
        onDecline={() => onDprChange(1)}
        onIncline={() => onDprChange(targetDpr)}
      />

      <color attach="background" args={[palette.background]} />
      <AuroraBackdrop
        skyTop={palette.skyTop}
        skyHorizon={palette.skyHorizon}
        auroraPrimary={palette.auroraPrimary}
        auroraSecondary={palette.auroraSecondary}
      />
      <SnowMountains color={palette.mountainColor} emissiveColor={palette.skyHorizon} />
      <IceLakeGround
        lakeBase={palette.lakeBase}
        horizonColor={palette.skyHorizon}
        auroraPrimary={palette.auroraPrimary}
        auroraSecondary={palette.auroraSecondary}
        accentColor={palette.accent}
        revealRef={revealRef}
        rippleExpandRef={rippleExpandRef}
        starGlowRef={starGlowRef}
        audioEnergyRef={audioEnergyRef}
      />
      <Stars radius={125} depth={45} count={counts.stars} factor={3.2} saturation={0} fade speed={0.8} />

      <Environment resolution={64}>
        <Lightformer intensity={2.2} position={[0, 8, -9]} scale={[12, 12, 1]} />
        <Lightformer
          intensity={2.8}
          position={[-6, 2, 4]}
          rotation={[0, Math.PI / 2, 0]}
          scale={[10, 3, 1]}
        />
        <Lightformer
          intensity={2.8}
          position={[6, 2, 4]}
          rotation={[0, -Math.PI / 2, 0]}
          scale={[10, 3, 1]}
        />
      </Environment>

      <ambientLight intensity={0.45} color={palette.auroraPrimary} />
      <pointLight position={[26, 28, 28]} intensity={110} color={palette.warmLight} />
      <pointLight position={[-26, 12, -24]} intensity={65} color={palette.auroraSecondary} />
      <pointLight position={[0, -14, 14]} intensity={40} color={palette.silver} />

      <group position={[0, -4.5, 0]}>
        <TreeFoliage
          state={sceneState}
          count={counts.foliage}
          color={palette.foliage}
          tipColor={palette.foliageTip}
          accentColor={palette.accent}
          revealRef={revealRef}
          audioEnergyRef={audioEnergyRef}
        />
        <SpiralRibbon
          sceneState={sceneState}
          color={palette.ribbonColor}
          ribbonDrawRef={ribbonDrawRef}
          audioEnergyRef={audioEnergyRef}
        />
        <CrystalTopStar
          sceneState={sceneState}
          color={palette.silver}
          accentColor={palette.accent}
          starPosRef={starPosRef}
          starFlashRef={starFlashRef}
          audioEnergyRef={audioEnergyRef}
        />
        <TreeOrnaments sceneState={sceneState} palette={palette} revealRef={revealRef} />
        <Suspense fallback={null}>
          {photoEntries.length > 0 && (
            <PolaroidOrnaments
              state={sceneState}
              photoEntries={photoEntries}
              count={counts.ornaments}
              palette={palette}
              revealRef={revealRef}
              onSelectPhoto={onSelectPhoto}
              nearestSourceIndexRef={nearestSourceIndexRef}
            />
          )}
          <ParticleDecorations
            state={sceneState}
            elementCount={counts.elements}
            lightCount={counts.lights}
            palette={palette}
            revealRef={revealRef}
            audioEnergyRef={audioEnergyRef}
          />
        </Suspense>
        <Snowfall count={counts.sparkles} intensity={settings.snow} color={palette.silver} />
      </group>

      <EffectComposer multisampling={0}>
        <Bloom
          luminanceThreshold={0.94}
          luminanceSmoothing={0.14}
          intensity={settings.bloom}
          radius={0.58}
          mipmapBlur
        />
        <Vignette eskil={false} offset={0.1} darkness={1.12} />
      </EffectComposer>
    </>
  );
}
