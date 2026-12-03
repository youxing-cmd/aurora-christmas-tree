import { useCallback, useRef } from 'react';
import type { RefObject } from 'react';

type AudioGraph = {
  context: AudioContext;
  analyser: AnalyserNode;
  data: Uint8Array<ArrayBuffer>;
};

const audioGraphRegistry = new WeakMap<HTMLAudioElement, AudioGraph>();

export const useAudioBeat = (
  audioRef: RefObject<HTMLAudioElement | null>,
  isPlaying: boolean,
) => {
  const energyRef = useRef(0);

  const ensureGraph = useCallback((audio: HTMLAudioElement) => {
    const existing = audioGraphRegistry.get(audio);
    if (existing) {
      if (existing.context.state === 'suspended') {
        void existing.context.resume().catch(() => {});
      }
      return existing;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      const context = new AudioCtx();
      const source = context.createMediaElementSource(audio);
      const analyser = context.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;
      source.connect(analyser);
      analyser.connect(context.destination);
      const graph: AudioGraph = {
        context,
        analyser,
        data: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)),
      };
      audioGraphRegistry.set(audio, graph);
      return graph;
    } catch {
      return null;
    }
  }, []);

  const sampleBeat = useCallback(
    (delta: number) => {
      const audio = audioRef.current;
      if (!audio || !isPlaying || audio.paused) {
        energyRef.current += (0 - energyRef.current) * Math.min(1, delta * 6);
        return energyRef.current;
      }

      const graph = ensureGraph(audio);
      if (!graph) {
        energyRef.current += (0 - energyRef.current) * Math.min(1, delta * 6);
        return energyRef.current;
      }

      graph.analyser.getByteFrequencyData(graph.data);
      const bins = Math.min(16, graph.data.length);
      let weightedSum = 0;
      let weightTotal = 0;
      for (let i = 0; i < bins; i += 1) {
        const weight = i < 6 ? 1.6 : 1;
        weightedSum += (graph.data[i] / 255) * weight;
        weightTotal += weight;
      }
      const target = weightTotal > 0 ? Math.min(1, weightedSum / weightTotal * 1.45) : 0;
      energyRef.current += (target - energyRef.current) * Math.min(1, delta * 14);
      return energyRef.current;
    },
    [audioRef, ensureGraph, isPlaying],
  );

  return { energyRef, sampleBeat };
};
