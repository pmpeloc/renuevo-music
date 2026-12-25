'use client';
import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import Button from '@/components/ui/Button';
import { MAX_MINUTES } from '@/lib/listen';

const PROBLEMS: Record<string, string> = {
  NotAllowedError: 'No hay permiso para usar el micrófono. Habilitalo en los ajustes del navegador y probá de nuevo.',
  NotFoundError: 'No encontramos un micrófono.',
};
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Graba comprimido y conserva lo grabado aunque se corte: una canción entera no se vuelve a cantar por un aviso. */
export default function AudioRecorder({ onRecorded }: { onRecorded: (audio: Blob | null) => void }) {
  const recorder = useRef<MediaRecorder | null>(null);
  const alive = useRef(true);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [problem, setProblem] = useState('');
  const recording = seconds !== null;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (recorder.current?.state === 'recording') recorder.current.stop();
    };
  }, []);

  useEffect(() => {
    if (!recording) return;
    const started = Date.now();
    const timer = setInterval(() => {
      const passed = Math.floor((Date.now() - started) / 1000);
      setSeconds(passed);
      if (passed >= MAX_MINUTES * 60 && recorder.current?.state === 'recording') recorder.current.stop();
    }, 500);
    // Que la pantalla no se apague sola mientras graba.
    let lock: WakeLockSentinel | null = null;
    let done = false;
    navigator.wakeLock?.request('screen').then(
      (got) => {
        if (done) void got.release();
        else lock = got;
      },
      () => {},
    );
    return () => {
      done = true;
      clearInterval(timer);
      void lock?.release();
    };
  }, [recording]);

  async function start() {
    setProblem('');
    onRecorded(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      if (!alive.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const chunks: Blob[] = [];
      const made = new MediaRecorder(stream, { audioBitsPerSecond: 160_000 });
      made.ondataavailable = ({ data }) => {
        if (data.size) chunks.push(data);
      };
      made.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        if (!alive.current) return;
        setSeconds(null);
        onRecorded(chunks.length ? new Blob(chunks, { type: made.mimeType }) : null);
      };
      stream.getTracks().forEach((track) => {
        track.onended = () => {
          if (made.state === 'recording') made.stop();
        };
      });
      made.start(1000);
      recorder.current = made;
      setSeconds(0);
    } catch (error) {
      setProblem(PROBLEMS[(error as Error)?.name] ?? 'No se pudo empezar a grabar. Probá de nuevo.');
    }
  }

  return (
    <div className='flex flex-col gap-3'>
      <div className='flex items-center gap-3'>
        {recording ? (
          <Button variant='danger' size='lg' icon={Square} onClick={() => recorder.current?.stop()}>
            Terminar
          </Button>
        ) : (
          <Button variant='secondary' size='lg' icon={Mic} onClick={start}>
            Empezar a grabar
          </Button>
        )}
        {recording && (
          <p role='timer' className='text-lg font-semibold tabular-nums text-text'>
            {clock(seconds)}
          </p>
        )}
      </div>
      <p className='text-[13px] text-muted'>
        Cantá la canción entera con un solo instrumento, cerca del celular. Dejá la app abierta mientras graba.
      </p>
      {problem && (
        <p role='alert' className='text-sm text-warning'>
          {problem}
        </p>
      )}
    </div>
  );
}
