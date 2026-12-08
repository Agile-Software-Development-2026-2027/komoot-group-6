import { useEffect, useRef, useState } from 'react';

// Durata reale dell'animazione: tutta l'escursione viene compressa in questi secondi
export const REPLAY_SECONDS = 30;

// Orologio dell'animazione: secondi di escursione trascorsi, avanzati a ogni frame.
// Quando arriva a durationSec chiama onEnd.
export function useReplayClock(durationSec, onEnd) {
  const [hikeTime, setHikeTime] = useState(0);
  const onEndRef = useRef(onEnd);

  useEffect(() => {
    onEndRef.current = onEnd;
  });

  useEffect(() => {
    const speed = durationSec / REPLAY_SECONDS;
    let start = null;
    let frame = requestAnimationFrame(function tick(now) {
      if (start === null) start = now;
      const time = Math.min(durationSec, ((now - start) / 1000) * speed);
      setHikeTime(time);
      if (time >= durationSec) onEndRef.current?.();
      else frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [durationSec]);

  return hikeTime;
}
