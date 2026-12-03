import type { PhotoPickMode } from '../types/tree';

export type Landmark = { x: number; y: number; z: number };

export type AnalyzedHand = {
  mirroredX: number;
  y: number;
  handedness: string;
  pinchStrength: number;
  gestureName: string;
  stateGesture: '' | 'Open_Palm' | 'Closed_Fist';
};

export const GESTURE_LABELS: Record<string, string> = {
  Open_Palm: '张开手掌',
  Closed_Fist: '握紧拳头',
  Pointing_Up: '手指向上',
  Thumb_Down: '拇指向下',
  Thumb_Up: '拇指向上',
  Victory: '剪刀手',
  ILoveYou: '爱心手势',
};

export const getGestureLabel = (name: string) => GESTURE_LABELS[name] ?? '';

const distance = (a: Landmark, b: Landmark) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export const analyzeHandLandmarks = (
  landmarks: Landmark[],
  handedness: string,
  cannedCategoryName: string,
  cannedScore: number,
): AnalyzedHand => {
  const palmX =
    (landmarks[0].x + landmarks[5].x + landmarks[9].x + landmarks[13].x + landmarks[17].x) / 5;
  const palmY =
    (landmarks[0].y + landmarks[5].y + landmarks[9].y + landmarks[13].y + landmarks[17].y) / 5;
  const mirroredX = 1 - palmX;
  const wrist = landmarks[0];
  const palmSize = distance(wrist, landmarks[9]) || 1e-6;
  const pinchRatio = distance(landmarks[4], landmarks[8]) / palmSize;
  const indexReach = distance(landmarks[8], wrist) / (distance(landmarks[5], wrist) || 1e-6);
  const middleReach = distance(landmarks[12], wrist) / (distance(landmarks[9], wrist) || 1e-6);

  let extended = 0;
  let curled = 0;
  ([[8, 5], [12, 9], [16, 13], [20, 17]] as const).forEach(([tipIndex, mcpIndex]) => {
    const ratio = distance(landmarks[tipIndex], wrist) / (distance(landmarks[mcpIndex], wrist) || 1e-6);
    if (ratio > 1.14) extended += 1;
    if (ratio < 0.88) curled += 1;
  });

  const geometricState: '' | 'Open_Palm' | 'Closed_Fist' =
    extended >= 3 && curled === 0
      ? 'Open_Palm'
      : curled >= 3 && extended === 0
        ? 'Closed_Fist'
        : '';

  const cannedName = cannedScore > 0.45 && cannedCategoryName !== 'None' ? cannedCategoryName : '';
  const gestureName = cannedName || geometricState;
  const cannedState =
    cannedName === 'Open_Palm' || cannedName === 'Closed_Fist' ? cannedName : '';
  const stateGesture = cannedState || geometricState;

  // Reject curled Closed_Fist while supporting clean single-hand and two-hand thumb-index pinch
  const pinchStrength =
    stateGesture !== 'Closed_Fist' && indexReach > 0.96 && (middleReach > 0.9 || extended >= 1)
      ? Math.min(1, Math.max(0, (0.45 - pinchRatio) / 0.29))
      : 0;

  return {
    mirroredX,
    y: Math.min(0.95, Math.max(0.05, palmY)),
    handedness,
    pinchStrength,
    gestureName,
    stateGesture,
  };
};

export const assignHandRoles = (
  hands: AnalyzedHand[],
  prevControlHandedness: string,
  prevControlX: number | null,
  lockedPhotoHandedness: string,
  lockedPhotoX: number | null,
): { controlIndex: number; photoIndex: number } => {
  if (hands.length === 0) return { controlIndex: -1, photoIndex: -1 };
  if (hands.length === 1) {
    const single = hands[0];
    const keepLocked =
      (lockedPhotoHandedness !== '' || lockedPhotoX !== null) && single.pinchStrength > 0.18;
    if (single.pinchStrength > 0.54 || keepLocked) {
      return { controlIndex: -1, photoIndex: 0 };
    }
    return { controlIndex: 0, photoIndex: -1 };
  }

  // Keep active photo-hand locked while zooming so hands never swap mid-pinch
  if (lockedPhotoHandedness || lockedPhotoX !== null) {
    let lockedIdx = lockedPhotoHandedness
      ? hands.findIndex((hand) => hand.handedness === lockedPhotoHandedness)
      : -1;
    if (lockedIdx < 0 && lockedPhotoX !== null) {
      lockedIdx =
        Math.abs(hands[0].mirroredX - lockedPhotoX) <= Math.abs(hands[1].mirroredX - lockedPhotoX)
          ? 0
          : 1;
    }
    if (lockedIdx >= 0 && hands[lockedIdx].pinchStrength > 0.18) {
      return {
        photoIndex: lockedIdx,
        controlIndex: lockedIdx === 0 ? 1 : 0,
      };
    }
  }

  const strongestPinch = hands[0].pinchStrength >= hands[1].pinchStrength ? 0 : 1;
  if (hands[strongestPinch].pinchStrength > 0.5) {
    return {
      photoIndex: strongestPinch,
      controlIndex: strongestPinch === 0 ? 1 : 0,
    };
  }

  if (prevControlHandedness) {
    const matchIndex = hands.findIndex((hand) => hand.handedness === prevControlHandedness);
    if (matchIndex >= 0 && hands.filter((hand) => hand.handedness === prevControlHandedness).length === 1) {
      return { controlIndex: matchIndex, photoIndex: -1 };
    }
  }

  if (prevControlX !== null) {
    const dist0 = Math.abs(hands[0].mirroredX - prevControlX);
    const dist1 = Math.abs(hands[1].mirroredX - prevControlX);
    return { controlIndex: dist0 <= dist1 ? 0 : 1, photoIndex: -1 };
  }

  return { controlIndex: 0, photoIndex: -1 };
};

export const pickNextPhotoIndex = (
  mode: PhotoPickMode,
  totalPhotos: number,
  lastIndex: number,
  nearestIndex: number,
  shuffleBag: number[],
): number => {
  if (totalPhotos <= 0) return 0;
  if (totalPhotos === 1) return 0;

  if (mode === 'sequence') {
    return (lastIndex + 1 + totalPhotos) % totalPhotos;
  }

  if (mode === 'nearest') {
    const clampedNearest = ((nearestIndex % totalPhotos) + totalPhotos) % totalPhotos;
    if (clampedNearest !== lastIndex) return clampedNearest;
    return (clampedNearest + 1) % totalPhotos;
  }

  if (shuffleBag.length === 0) {
    for (let i = 0; i < totalPhotos; i += 1) shuffleBag.push(i);
    for (let i = shuffleBag.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = shuffleBag[i];
      shuffleBag[i] = shuffleBag[j];
      shuffleBag[j] = tmp;
    }
    if (shuffleBag[shuffleBag.length - 1] === lastIndex && shuffleBag.length > 1) {
      const swap = shuffleBag[0];
      shuffleBag[0] = shuffleBag[shuffleBag.length - 1];
      shuffleBag[shuffleBag.length - 1] = swap;
    }
  }

  const picked = shuffleBag.pop();
  if (picked === undefined || picked >= totalPhotos) {
    return (lastIndex + 1) % totalPhotos;
  }
  return picked;
};
