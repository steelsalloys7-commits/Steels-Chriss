import {useCallback, useEffect, useRef, useState} from 'react';

export function useAudioReactive(enabled: boolean) {
  const binsRef = useRef<Float32Array>(new Float32Array(64));
  const activeRef = useRef<boolean>(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const stop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    activeRef.current = false;
    setIsListening(false);
  }, []);

  useEffect(() => {
    if (!enabled) {
      stop();
      setMicError(null);
      return;
    }

    let cancelled = false;
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setMicError('Audio input is unavailable in this browser. Ambient wave is active.');
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as {webkitAudioContext: typeof AudioContext})
            .webkitAudioContext;
        const audioCtx = new AudioCtx();
        audioCtxRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.78;
        source.connect(analyser);

        const freqData = new Uint8Array(analyser.frequencyBinCount);
        setMicError(null);
        setIsListening(true);
        activeRef.current = true;

        const tick = () => {
          if (cancelled) return;
          analyser.getByteFrequencyData(freqData);
          let sum = 0;
          for (let i = 0; i < 64; i++) {
            const v = (freqData[i] || 0) / 200;
            binsRef.current[i] = Math.min(1.5, v);
            sum += v;
          }
          activeRef.current = sum > 0.04;
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch {
        if (!cancelled) {
          setMicError('Microphone permission declined. Using gentle ambient wave.');
          activeRef.current = false;
          setIsListening(false);
        }
      }
    }

    void start();
    return () => {
      cancelled = true;
      stop();
    };
  }, [enabled, stop]);

  return {binsRef, activeRef, isListening, micError};
}
