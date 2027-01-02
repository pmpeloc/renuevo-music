'use client';
import { useEffect, useRef, type RefObject } from 'react';
import { createFollower, type Follower } from '@/lib/follow';

/** Va antes del efecto que lo usa: se crea primero. */
export function useFollower(box: RefObject<HTMLElement | null>): RefObject<Follower | null> {
  const follower = useRef<Follower | null>(null);
  useEffect(() => {
    if (!box.current) return;
    const made = createFollower(box.current);
    follower.current = made;
    return () => made.stop();
  }, [box]);
  return follower;
}
