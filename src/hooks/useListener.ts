'use client';
import { useEffect, useRef, useState } from 'react';
import { createListener, type Listener, type ListenOptions, type ListenState } from '@/lib/voice/listener';
import { useWakeLock } from './useWakeLock';

/** El micrófono de una pantalla: al salir se apaga y lo grabado se descarta. Mientras escucha, el celular no se bloquea. */
export function useListener<T>(options: Omit<ListenOptions<T>, 'onState'>) {
  const [state, setState] = useState<ListenState>({ step: 'idle' });
  const latest = useRef(options);
  const listener = useRef<Listener | null>(null);
  const { maxSeconds, enough } = options;

  useEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    const made = createListener<T>({
      maxSeconds,
      enough,
      analyze: (samples, sampleRate) => latest.current.analyze(samples, sampleRate),
      onState: setState,
      onResult: (result) => latest.current.onResult(result),
      onProblem: (problem) => latest.current.onProblem(problem),
    });
    listener.current = made;
    return () => made.cancel();
  }, [maxSeconds, enough]);

  useWakeLock(state.step === 'asking' || state.step === 'listening');

  return {
    state,
    begin: () => void listener.current?.begin(),
    finish: () => void listener.current?.finish(),
    cancel: () => listener.current?.cancel(),
  };
}
