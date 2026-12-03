import { useEffect, useRef } from 'react';
import type { MutableRefObject } from 'react';
import type { GestureRecognizer as GestureRecognizerInstance } from '@mediapipe/tasks-vision';
import type { HandMotionInput, PhotoFocus, PhotoPickMode, SceneState } from '../types/tree';
import {
  analyzeHandLandmarks,
  assignHandRoles,
  getGestureLabel,
  pickNextPhotoIndex,
} from './handTracking';

type GestureControllerProps = {
  sceneState: SceneState;
  photoFocusOpen: boolean;
  sensitivity: number;
  handMotionRef: MutableRefObject<HandMotionInput>;
  gestureZoomRef: MutableRefObject<number>;
  onGesture: (state: SceneState) => void;
  onStatus: (status: string) => void;
  onPhotoFocus: (focus: PhotoFocus | null) => void;
  photoCount: number;
  photoPickMode: PhotoPickMode;
  nearestSourceIndexRef: MutableRefObject<number>;
  debugMode: boolean;
};

const STATE_CONFIRM_FRAMES = 7;
const STATE_COOLDOWN_MS = 1400;
const PINCH_CONFIRM_FRAMES = 2;
const PINCH_COOLDOWN_MS = 380;

export default function GestureController({
  sceneState,
  photoFocusOpen,
  sensitivity,
  handMotionRef,
  gestureZoomRef,
  onGesture,
  onStatus,
  onPhotoFocus,
  photoCount,
  photoPickMode,
  nearestSourceIndexRef,
  debugMode,
}: GestureControllerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const callbacksRef = useRef({
    onGesture,
    onStatus,
    onPhotoFocus,
  });
  const debugModeRef = useRef(debugMode);
  const photoCountRef = useRef(photoCount);
  const photoPickModeRef = useRef(photoPickMode);
  const sceneStateRef = useRef(sceneState);
  const photoFocusOpenRef = useRef(photoFocusOpen);
  const sensitivityRef = useRef(sensitivity);

  useEffect(() => {
    callbacksRef.current = {
      onGesture,
      onStatus,
      onPhotoFocus,
    };
  }, [onGesture, onStatus, onPhotoFocus]);

  useEffect(() => {
    debugModeRef.current = debugMode;
  }, [debugMode]);

  useEffect(() => {
    photoCountRef.current = photoCount;
  }, [photoCount]);

  useEffect(() => {
    photoPickModeRef.current = photoPickMode;
  }, [photoPickMode]);

  useEffect(() => {
    sceneStateRef.current = sceneState;
  }, [sceneState]);

  useEffect(() => {
    photoFocusOpenRef.current = photoFocusOpen;
  }, [photoFocusOpen]);

  useEffect(() => {
    sensitivityRef.current = sensitivity;
  }, [sensitivity]);

  useEffect(() => {
    let disposed = false;
    let gestureRecognizer: GestureRecognizerInstance | null = null;
    let visionModule: typeof import('@mediapipe/tasks-vision') | null = null;
    let stream: MediaStream | null = null;
    let requestRef: number | null = null;
    let lastStatusUpdate = 0;
    let candidateGesture = '';
    let candidateFrames = 0;
    let stateCooldownUntil = 0;
    let lastProgressStatus = '';
    let lastPalmX: number | null = null;
    let lastFrameTime = 0;
    let smoothedVelocity = 0;
    let coastSpeed = 0;
    let lastDx = 0;
    let wasControlVisible = false;
    let lastRecognizeTime = 0;
    let lastVideoTime = -1;
    let lastControlIndex = -1;
    let prevControlHandedness = '';
    let prevControlX: number | null = null;
    let lockedPhotoHandedness = '';
    let lockedPhotoX: number | null = null;
    let pinchFrames = 0;
    let pinchCooldownUntil = 0;
    let smoothedPinch = 0;
    let photoFocusActive = false;
    let wasPhotoActive = false;
    let lastPhotoIndex = -1;
    let lastPhotoSeenTime = 0;
    let isPhotoOverlayShown = false;
    let lastStatusText = '';
    const shuffleBag: number[] = [];

    const updateStatus = (status: string, force = false) => {
      const now = performance.now();
      if (!force && status === lastStatusText) return;
      if (force || now - lastStatusUpdate > 320) {
        callbacksRef.current.onStatus(status);
        lastStatusUpdate = now;
        lastStatusText = status;
      }
    };

    const stopStream = () => {
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
    };

    const closeRecognizer = () => {
      gestureRecognizer?.close();
      gestureRecognizer = null;
    };

    const resetHandMotion = () => {
      handMotionRef.current.pendingDeltaAzimuth = 0;
      handMotionRef.current.inertiaSpeed = 0;
      handMotionRef.current.edgeHoldSpeed = 0;
      handMotionRef.current.pitchTarget = null;
      handMotionRef.current.handVisible = false;
    };

    const setup = async () => {
      updateStatus('正在加载本地 AI...', true);
      try {
        visionModule = await import('@mediapipe/tasks-vision');
        if (disposed) return;
        const vision = await visionModule.FilesetResolver.forVisionTasks(
          `${import.meta.env.BASE_URL}mediapipe/wasm`,
        );
        if (disposed) return;

        const options = {
          baseOptions: {
            modelAssetPath: `${import.meta.env.BASE_URL}models/gesture_recognizer.task`,
            delegate: 'GPU' as const,
          },
          runningMode: 'VIDEO' as const,
          numHands: 2,
          minHandDetectionConfidence: 0.48,
          minHandPresenceConfidence: 0.48,
          minTrackingConfidence: 0.5,
          cannedGesturesClassifierOptions: { scoreThreshold: 0.45 },
        };

        try {
          gestureRecognizer = await visionModule.GestureRecognizer.createFromOptions(vision, options);
        } catch {
          if (disposed) return;
          gestureRecognizer = await visionModule.GestureRecognizer.createFromOptions(vision, {
            ...options,
            baseOptions: { ...options.baseOptions, delegate: 'CPU' as const },
          });
        }

        if (disposed) {
          closeRecognizer();
          return;
        }

        if (!navigator.mediaDevices?.getUserMedia) {
          closeRecognizer();
          updateStatus('手动模式 · 摄像头不可用', true);
          return;
        }

        updateStatus('正在请求摄像头权限...', true);
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 320 },
            height: { ideal: 240 },
            frameRate: { ideal: 24 },
            facingMode: 'user',
          },
        });
        if (disposed || !videoRef.current) {
          stopStream();
          closeRecognizer();
          return;
        }
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        if (disposed) {
          stopStream();
          closeRecognizer();
          return;
        }
        updateStatus('AI 已就绪 · 手掌左右挥动转树', true);
        predictWebcam();
      } catch (error) {
        stopStream();
        closeRecognizer();
        if (disposed) return;
        console.warn('Gesture recognition unavailable:', error);
        resetHandMotion();
        updateStatus('手动模式 · 摄像头或 AI 不可用', true);
      }
    };

    const predictWebcam = () => {
      if (disposed || !gestureRecognizer || !visionModule || !videoRef.current || !canvasRef.current) {
        return;
      }

      const video = videoRef.current;
      const canvas = canvasRef.current;
      const recognizer = gestureRecognizer;
      const vision = visionModule;
      if (video.readyState < 2 || video.videoWidth === 0) {
        requestRef = requestAnimationFrame(predictWebcam);
        return;
      }

      try {
        const timestamp = performance.now();
        if (timestamp - lastRecognizeTime < 68 || video.currentTime === lastVideoTime) {
          requestRef = requestAnimationFrame(predictWebcam);
          return;
        }
        lastRecognizeTime = timestamp;
        lastVideoTime = video.currentTime;
        const results = recognizer.recognizeForVideo(video, timestamp);

        if (debugModeRef.current) {
          if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth;
          if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight;
          const context = canvas.getContext('2d');
          if (context) {
            context.clearRect(0, 0, canvas.width, canvas.height);
            const drawingUtils = new vision.DrawingUtils(context);
            results.landmarks.forEach((landmarks) => {
              drawingUtils.drawConnectors(landmarks, vision.GestureRecognizer.HAND_CONNECTIONS, {
                color: '#FFD700',
                lineWidth: 2,
              });
              drawingUtils.drawLandmarks(landmarks, { color: '#FF0000', lineWidth: 1 });
            });
          }
        }

        const hands = results.landmarks.map((landmarks, handIndex) => {
          const gesture = results.gestures[handIndex]?.[0];
          const handedness = results.handednesses?.[handIndex]?.[0]?.categoryName ?? '';
          return analyzeHandLandmarks(
            landmarks,
            handedness,
            gesture?.categoryName ?? '',
            gesture?.score ?? 0,
          );
        });

        const { controlIndex, photoIndex } = assignHandRoles(
          hands,
          prevControlHandedness,
          prevControlX,
          lockedPhotoHandedness,
          lockedPhotoX,
        );

        let handVisible = false;
        let offset = 0;
        let direction: 'left' | 'right' | 'center' = 'center';
        let gestureName = '';
        let stateGesture: '' | 'Open_Palm' | 'Closed_Fist' = '';

        if (controlIndex >= 0 && !photoFocusOpenRef.current) {
          const controlHand = hands[controlIndex];
          handVisible = true;
          gestureName = controlHand.gestureName;
          stateGesture = controlHand.stateGesture;
          prevControlHandedness = controlHand.handedness;
          prevControlX = controlHand.mirroredX;

          if (controlIndex !== lastControlIndex || !wasControlVisible) {
            lastPalmX = controlHand.mirroredX;
            lastFrameTime = timestamp;
            smoothedVelocity = 0;
            coastSpeed = 0;
            lastDx = 0;
            lastControlIndex = controlIndex;
          }
          const dt = lastFrameTime
            ? Math.min(0.12, Math.max(0.016, (timestamp - lastFrameTime) / 1000))
            : 1 / 18;
          const dx = lastPalmX === null ? 0 : controlHand.mirroredX - lastPalmX;
          const effectiveDx = Math.abs(dx) > 0.0022 ? dx : 0;
          lastDx = dx;
          const rawVelocity = Math.max(-1.6, Math.min(1.6, effectiveDx / dt));
          smoothedVelocity += (rawVelocity - smoothedVelocity) * 0.3;
          lastPalmX = controlHand.mirroredX;
          lastFrameTime = timestamp;

          offset = controlHand.mirroredX - 0.5;
          const sens = sensitivityRef.current;

          if (effectiveDx !== 0) {
            handMotionRef.current.pendingDeltaAzimuth += -effectiveDx * 3.8 * sens;
            if (Math.abs(smoothedVelocity) > 0.18) {
              coastSpeed = Math.max(
                -0.045 * sens,
                Math.min(0.045 * sens, -smoothedVelocity * 0.018 * sens),
              );
            } else {
              coastSpeed *= Math.exp(-dt * 6);
            }
          } else {
            coastSpeed *= Math.exp(-dt * 6.5);
            if (Math.abs(coastSpeed) < 0.0005) coastSpeed = 0;
          }

          let edgeHold = 0;
          if (controlHand.mirroredX > 0.8) {
            edgeHold = -((controlHand.mirroredX - 0.8) / 0.2) * 0.018 * sens;
          } else if (controlHand.mirroredX < 0.2) {
            edgeHold = ((0.2 - controlHand.mirroredX) / 0.2) * 0.018 * sens;
          }

          const pitchTarget = Math.max(0.96, Math.min(1.6, 1.38 + (controlHand.y - 0.5) * 0.45));
          handMotionRef.current.inertiaSpeed = coastSpeed * 0.4;
          handMotionRef.current.edgeHoldSpeed = edgeHold;
          handMotionRef.current.pitchTarget = pitchTarget;
          handMotionRef.current.handVisible = true;
          wasControlVisible = true;

          const moveBias = effectiveDx !== 0 ? -effectiveDx : edgeHold + coastSpeed;
          direction = moveBias < -0.0015 ? 'right' : moveBias > 0.0015 ? 'left' : 'center';
        } else {
          if (wasControlVisible) {
            handMotionRef.current.inertiaSpeed = photoFocusOpenRef.current ? 0 : coastSpeed;
            coastSpeed = 0;
            wasControlVisible = false;
          }
          if (photoFocusOpenRef.current) {
            handMotionRef.current.pendingDeltaAzimuth = 0;
            handMotionRef.current.inertiaSpeed = 0;
          }
          handMotionRef.current.edgeHoldSpeed = 0;
          handMotionRef.current.pitchTarget = null;
          handMotionRef.current.handVisible = false;
          lastPalmX = null;
          lastFrameTime = 0;
          smoothedVelocity = 0;
          lastDx = 0;
          lastControlIndex = -1;
          if (controlIndex < 0) {
            prevControlHandedness = '';
            prevControlX = null;
          }
        }

        const totalPhotos = photoCountRef.current;
        if (photoIndex >= 0 && totalPhotos > 0) {
          const photoHand = hands[photoIndex];
          smoothedPinch += (photoHand.pinchStrength - smoothedPinch) * 0.42;
          if (!photoFocusActive) {
            if (smoothedPinch > 0.48 && timestamp >= pinchCooldownUntil) {
              pinchFrames += 1;
              if (pinchFrames >= PINCH_CONFIRM_FRAMES) {
                photoFocusActive = true;
                lockedPhotoHandedness = photoHand.handedness;
                lockedPhotoX = photoHand.mirroredX;
                pinchFrames = 0;
              }
            } else {
              pinchFrames = 0;
            }
          } else if (smoothedPinch < 0.22) {
            photoFocusActive = false;
            lockedPhotoHandedness = '';
            lockedPhotoX = null;
            pinchCooldownUntil = timestamp + PINCH_COOLDOWN_MS;
          } else {
            lockedPhotoHandedness = photoHand.handedness;
            lockedPhotoX = photoHand.mirroredX;
          }
        } else if (!(wasPhotoActive && timestamp - lastPhotoSeenTime < 360)) {
          if (photoFocusActive) {
            pinchCooldownUntil = timestamp + PINCH_COOLDOWN_MS;
          }
          photoFocusActive = false;
          pinchFrames = 0;
          smoothedPinch = 0;
          lockedPhotoHandedness = '';
          lockedPhotoX = null;
        } else {
          // Grace window during momentary single-frame hand tracking dropout
          smoothedPinch *= 0.92;
        }

        let photoStatus = '';
        if (photoFocusActive && photoIndex >= 0 && totalPhotos > 0) {
          if (!wasPhotoActive) {
            lastPhotoIndex = pickNextPhotoIndex(
              photoPickModeRef.current,
              totalPhotos,
              lastPhotoIndex,
              nearestSourceIndexRef.current,
              shuffleBag,
            );
          }
          lastPhotoSeenTime = timestamp;
          const index = lastPhotoIndex % totalPhotos;
          const targetZoom = 0.94 + Math.max(0, Math.min(1, smoothedPinch)) * 0.18;
          gestureZoomRef.current = targetZoom;
          if (!isPhotoOverlayShown || !wasPhotoActive) {
            callbacksRef.current.onPhotoFocus({ index, zoom: targetZoom, source: 'gesture' });
            isPhotoOverlayShown = true;
          }
          photoStatus = `照片预览 · 第 ${index + 1}/${totalPhotos} 张 · 松开退出`;
        } else if (photoFocusActive && timestamp - lastPhotoSeenTime < 360) {
          photoStatus = '照片识别稳定中';
        } else if (isPhotoOverlayShown) {
          gestureZoomRef.current = 1;
          callbacksRef.current.onPhotoFocus(null);
          isPhotoOverlayShown = false;
        }
        wasPhotoActive = photoFocusActive;

        // Only allow scatter/form transition when palm holds relatively still near center
        const desiredState: SceneState | '' =
          stateGesture === 'Open_Palm' && sceneStateRef.current === 'FORMED'
            ? 'CHAOS'
            : stateGesture === 'Closed_Fist' && sceneStateRef.current === 'CHAOS'
              ? 'FORMED'
              : '';

        const canConfirmState =
          !photoFocusOpenRef.current &&
          desiredState !== '' &&
          timestamp >= stateCooldownUntil &&
          handVisible &&
          Math.abs(offset) < 0.24 &&
          Math.abs(smoothedVelocity) < 0.28 &&
          Math.abs(lastDx) < 0.008;

        if (canConfirmState && desiredState) {
          candidateFrames = stateGesture === candidateGesture ? candidateFrames + 1 : 1;
          candidateGesture = stateGesture;
          const targetLabel = desiredState === 'CHAOS' ? '散开' : '聚合';
          const progressStatus = `${getGestureLabel(stateGesture)} · 稳住${targetLabel}`;
          if (progressStatus !== lastProgressStatus) {
            updateStatus(progressStatus, true);
            lastProgressStatus = progressStatus;
          }
          if (candidateFrames >= STATE_CONFIRM_FRAMES) {
            callbacksRef.current.onGesture(desiredState);
            candidateFrames = 0;
            candidateGesture = '';
            lastProgressStatus = '';
            stateCooldownUntil = timestamp + STATE_COOLDOWN_MS;
            updateStatus(
              desiredState === 'CHAOS' ? '已散开 · 握拳可聚合' : '已聚合 · 张掌可散开',
              true,
            );
          }
        } else {
          candidateGesture = '';
          candidateFrames = 0;
          lastProgressStatus = '';
          let controlStatus: string;
          if (photoFocusOpenRef.current) {
            controlStatus = photoStatus || '正在预览照片 · 松开捏合返回圣诞树';
          } else if (handVisible) {
            const label = getGestureLabel(gestureName);
            const prefix = label ? `${label} · ` : '';
            if (direction === 'center') {
              controlStatus = `${prefix}手掌居中 · 左右挥动旋转圣诞树`;
            } else {
              controlStatus = `${prefix}正随手掌向${direction === 'right' ? '右' : '左'}旋转`;
            }
          } else {
            controlStatus = '左右挥动转树 · 双指捏合看照片';
          }
          if (!photoFocusOpenRef.current && photoStatus) {
            updateStatus(`${controlStatus}｜${photoStatus}`);
          } else {
            updateStatus(controlStatus);
          }
        }
      } catch (error) {
        stopStream();
        closeRecognizer();
        console.warn('Gesture frame failed:', error);
        resetHandMotion();
        updateStatus('手动模式 · 手势识别已暂停', true);
        return;
      }

      requestRef = requestAnimationFrame(predictWebcam);
    };

    setup();
    return () => {
      disposed = true;
      if (requestRef !== null) cancelAnimationFrame(requestRef);
      stopStream();
      closeRecognizer();
      resetHandMotion();
      gestureZoomRef.current = 1;
      callbacksRef.current.onPhotoFocus(null);
    };
  }, [nearestSourceIndexRef, handMotionRef, gestureZoomRef]);

  return (
    <>
      <video
        ref={videoRef}
        aria-hidden
        style={{
          opacity: debugMode ? 0.6 : 0,
          position: 'fixed',
          top: 0,
          right: 0,
          width: debugMode ? '320px' : '1px',
          zIndex: debugMode ? 100 : -1,
          pointerEvents: 'none',
          transform: 'scaleX(-1)',
        }}
        playsInline
        muted
        autoPlay
      />
      <canvas
        ref={canvasRef}
        aria-hidden
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          width: debugMode ? '320px' : '1px',
          height: debugMode ? 'auto' : '1px',
          zIndex: debugMode ? 101 : -1,
          pointerEvents: 'none',
          transform: 'scaleX(-1)',
        }}
      />
    </>
  );
}
