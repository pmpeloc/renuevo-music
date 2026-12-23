'use client';

import { useImperativeHandle, useRef, useState, type ClipboardEvent, type Ref } from 'react';
import { TriangleAlert } from 'lucide-react';
import type { ChartIssue } from '@/lib/chart';
import { markSection } from '@/lib/chartEdit';

export type ChartTextareaHandle = {
  insert: (text: string, all: boolean) => void;
  /** Marca que en el renglón del cursor empieza esa parte. */
  mark: (name: string) => void;
  focusLine: (line: number) => void;
};

type ChartTextareaProps = {
  ref: Ref<ChartTextareaHandle>;
  id: string;
  value: string;
  issues: ChartIssue[];
  onChange: (value: string) => void;
  /** Recibe lo pegado y si reemplaza todo el texto. Devuelve `true` si ya lo resolvió. */
  onPaste: (text: string, all: boolean) => boolean;
  disabled?: boolean;
};

// El campo y su copia invisible tienen que cortar los renglones en el mismo lugar.
const TEXT = 'col-start-1 row-start-1 min-w-0 py-3 pr-3 pl-11 text-base leading-6 whitespace-pre-wrap [overflow-wrap:anywhere]';

/** Un campo que crece con el texto y marca cada aviso al lado de su renglón. */
export default function ChartTextarea({ ref, id, value, issues, onChange, onPaste, disabled }: ChartTextareaProps) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [openLine, setOpenLine] = useState<number | null>(null);

  function insertText(el: HTMLTextAreaElement, text: string) {
    // Así «deshacer» sigue funcionando. Está en desuso pero no tiene reemplazo; si no anda, se cambia el valor.
    if (!document.execCommand('insertText', false, text)) {
      el.setRangeText(text, el.selectionStart, el.selectionEnd, 'end');
      onChange(el.value);
    }
  }

  useImperativeHandle(ref, () => ({
    insert(text, all) {
      const el = field.current;
      if (!el) return;
      el.focus();
      if (all) el.select();
      insertText(el, text);
    },
    mark(name) {
      const el = field.current;
      if (!el) return;
      const { start, end, text } = markSection(el.value, el.selectionStart, name);
      el.focus({ preventScroll: true });
      el.setSelectionRange(start, end);
      insertText(el, text);
    },
    focusLine(line) {
      const el = field.current;
      if (!el) return;
      const lines = el.value.split('\n');
      const start = lines.slice(0, line - 1).reduce((sum, l) => sum + l.length + 1, 0);
      el.focus({ preventScroll: true });
      el.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0));
      document.getElementById(`${id}-${line}`)?.scrollIntoView({ block: 'center' });
      setOpenLine(line);
    },
  }));

  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const { selectionStart, selectionEnd, value: current } = event.currentTarget;
    const all = !(current.slice(0, selectionStart) + current.slice(selectionEnd)).trim();
    if (onPaste(event.clipboardData.getData('text/plain'), all)) event.preventDefault();
  }

  return (
    <div className='relative grid min-h-[45dvh] rounded-xl'>
      <textarea
        ref={field}
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => {
          setOpenLine(null);
          onChange(event.target.value);
        }}
        onPaste={handlePaste}
        placeholder={'Pegá acá la canción, o escribila así:\n\n{Verso 1}\n[D]Cuando llega la ma[A]ñana'}
        autoCapitalize='sentences'
        spellCheck={false}
        className={`input-ring w-full resize-none overflow-hidden rounded-xl border border-field-border bg-surface-2 text-text ${TEXT}`}
      />
      <div className={`pointer-events-none border border-transparent ${TEXT}`}>
        {value.split('\n').map((text, i) => {
          const line = i + 1;
          const own = issues.filter((issue) => issue.line === line);
          return (
            <div key={i} id={own.length ? `${id}-${line}` : undefined} className='relative'>
              <span aria-hidden='true' className='invisible'>
                {text || '\u00a0'}
              </span>
              {own.length > 0 && (
                <button
                  type='button'
                  aria-label={`Aviso en el renglón ${line}`}
                  aria-expanded={openLine === line}
                  onClick={() => setOpenLine(openLine === line ? null : line)}
                  className='pointer-events-auto absolute top-0 -left-11 flex h-6 w-11 items-center justify-center text-warning'>
                  <TriangleAlert size={18} aria-hidden='true' />
                </button>
              )}
              {openLine === line && own.length > 0 && (
                <div className='pointer-events-auto absolute top-full right-0 left-0 z-10 rounded-xl border border-border-strong bg-surface px-3 py-2 text-sm leading-relaxed text-text shadow-[0_16px_40px_rgba(0,0,0,0.2)]'>
                  {own.map(({ text: what, reason }, j) => (
                    <p key={j}>
                      {what !== text.trim() && <b>{what}: </b>}
                      {reason}
                    </p>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
