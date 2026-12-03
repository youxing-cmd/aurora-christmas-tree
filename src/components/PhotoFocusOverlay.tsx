import { useEffect, useRef, useState } from 'react';
import type { MutableRefObject, TouchEventHandler, WheelEventHandler } from 'react';
import type { PhotoEntry, PhotoFocus } from '../types/tree';

export default function PhotoFocusOverlay({
  focus,
  entries,
  gestureZoomRef,
  onStep,
  onRandom,
  onClose,
}: {
  focus: PhotoFocus | null;
  entries: PhotoEntry[];
  gestureZoomRef?: MutableRefObject<number>;
  onStep: (delta: number) => void;
  onRandom: () => void;
  onClose: () => void;
}) {
  const [visible, setVisible] = useState(false);
  const [closing, setClosing] = useState(false);
  const [manualZoom, setManualZoom] = useState(1);
  const lastFocusRef = useRef<PhotoFocus | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const polaroidRef = useRef<HTMLDivElement>(null);
  const smoothScaleRef = useRef(1);
  const active = focus !== null;

  useEffect(() => {
    if (focus) {
      lastFocusRef.current = focus;
      if (focus.source === 'gesture') {
        smoothScaleRef.current = gestureZoomRef?.current ?? focus.zoom;
      } else {
        setManualZoom(1);
      }
    }
  }, [focus, gestureZoomRef]);

  useEffect(() => {
    if (active) {
      setVisible(true);
      setClosing(false);
      return;
    }
    setClosing(true);
    const timer = window.setTimeout(() => {
      setVisible(false);
      setClosing(false);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [active]);

  const shown = focus ?? lastFocusRef.current;
  const isGesture = shown?.source === 'gesture';
  const total = entries.length;
  const index = shown ? Math.max(0, Math.min(shown.index, total - 1)) : -1;
  const currentEntry = index >= 0 ? entries[index] : null;
  const effectiveZoom = isGesture
    ? (gestureZoomRef?.current ?? shown.zoom)
    : Math.min(2.2, Math.max(0.85, manualZoom));

  // 60fps continuous spring smoothing during two-finger gesture pinch (zero React re-renders)
  useEffect(() => {
    if (!visible || !isGesture || !gestureZoomRef) return;
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;
      const target = gestureZoomRef.current;
      const alpha = 1 - Math.exp(-dt * 15);
      smoothScaleRef.current += (target - smoothScaleRef.current) * alpha;
      if (polaroidRef.current) {
        polaroidRef.current.style.transform = `scale(${smoothScaleRef.current.toFixed(4)})`;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [visible, isGesture, gestureZoomRef]);

  useEffect(() => {
    if (!shown || total === 0) return;
    const next = new Image();
    next.src = entries[(index + 1) % total].url;
  }, [entries, index, shown, total]);

  const handleWheel: WheelEventHandler<HTMLDivElement> = (event) => {
    if (shown?.source === 'gesture') return;
    event.stopPropagation();
    setManualZoom((prev) =>
      Math.min(2.2, Math.max(0.85, Number((prev - event.deltaY * 0.0012).toFixed(2)))),
    );
  };

  const handleTouchStart: TouchEventHandler<HTMLDivElement> = (event) => {
    touchStartXRef.current = event.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd: TouchEventHandler<HTMLDivElement> = (event) => {
    if (touchStartXRef.current === null) return;
    const endX = event.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const deltaX = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(deltaX) > 48) {
      onStep(deltaX > 0 ? -1 : 1);
    }
  };

  if (!visible || !shown || !currentEntry || total === 0) return null;

  const metaParts = [currentEntry.date, currentEntry.group].filter(Boolean);

  return (
    <div
      className={`photo-focus-overlay${isGesture ? ' is-gesture' : ''}${closing ? ' is-closing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="照片放大预览"
      onClick={onClose}
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {!isGesture && (
        <button type="button" className="photo-focus-close" onClick={onClose}>
          关闭
        </button>
      )}
      <figure
        className={`photo-focus-frame${closing ? ' is-closing' : ''}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div
          ref={polaroidRef}
          className="photo-focus-polaroid"
          style={isGesture ? undefined : { transform: `scale(${effectiveZoom})` }}
        >
          <img
            className="photo-focus-image"
            src={currentEntry.url}
            alt={`回忆照片 ${index + 1}`}
          />
          {metaParts.length > 0 && (
            <div className="photo-focus-stamp">{metaParts.join(' · ')}</div>
          )}
        </div>

        {!isGesture && (
          <div className="photo-focus-toolbar">
            <button
              type="button"
              className="photo-focus-nav"
              onClick={() => onStep(-1)}
              disabled={total <= 1}
            >
              ← 上一张
            </button>
            <button
              type="button"
              className="photo-focus-nav"
              onClick={onRandom}
              disabled={total <= 1}
            >
              随机回忆
            </button>
            <button
              type="button"
              className="photo-focus-nav"
              onClick={() => onStep(1)}
              disabled={total <= 1}
            >
              下一张 →
            </button>
          </div>
        )}

        <figcaption className="photo-focus-caption">
          第 {index + 1} / {total} 张 ·{' '}
          {isGesture
            ? '捏合微调尺寸 · 松开手指返回圣诞树'
            : shown.source === 'tour'
              ? '自动巡游中 · 点击下一张或空白处退出'
              : '滚轮缩放 · ← / → 切换 · 点击空白处关闭'}
        </figcaption>
      </figure>
    </div>
  );
}
