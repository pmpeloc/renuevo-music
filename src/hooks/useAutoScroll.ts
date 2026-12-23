'use client';
import { useEffect, useState, type RefObject } from 'react';

const PX_PER_SECOND = 4;

/** Baja solo, a `speed` (1 a 10), hasta el final o hasta que se lo frena. */
export function useAutoScroll(ref: RefObject<HTMLElement | null>, speed: number) {
  const [running, setRunning] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!running || !el) return;
    let frame = 0;
    let last: number | null = null;
    // Con velocidades bajas cada cuadro avanza menos de un píxel, y `scrollTop` puede redondear.
    let position = el.scrollTop;

    function step(now: number) {
      if (!el) return;
      const seconds = last === null ? 0 : Math.min((now - last) / 1000, 0.1);
      last = now;
      if (Math.abs(el.scrollTop - position) > 2) position = el.scrollTop;
      position += speed * PX_PER_SECOND * seconds;
      el.scrollTop = position;
      if (position >= el.scrollHeight - el.clientHeight) setRunning(false);
      else frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [ref, running, speed]);

  return { running, setRunning };
}
