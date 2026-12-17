'use client';

import { useId, useState } from 'react';
import Sheet from '@/components/ui/Sheet';
import Button from '@/components/ui/Button';

type ConfirmDialogProps = {
  title: string;
  description: string;
  cancelLabel: string;
  confirmLabel: string;
  pendingLabel: string;
  error?: string;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  /** Si se indica, hay que tipear esta palabra antes de poder confirmar. */
  confirmWord?: string;
};

export default function ConfirmDialog({
  title,
  description,
  cancelLabel,
  confirmLabel,
  pendingLabel,
  error,
  pending,
  onCancel,
  onConfirm,
  confirmWord,
}: ConfirmDialogProps) {
  const descriptionId = useId();
  const wordInputId = useId();
  const [typedWord, setTypedWord] = useState('');
  const wordMatches = !confirmWord || typedWord.trim().toLowerCase() === confirmWord.toLowerCase();

  return (
    <Sheet
      open
      title={title}
      describedBy={descriptionId}
      onClose={() => {
        if (!pending) onCancel();
      }}
      footer={
        <div className='flex gap-3'>
          <Button variant='secondary' className='flex-1' disabled={pending} onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button
            variant='danger'
            className='flex-1'
            disabled={pending || !wordMatches}
            onClick={onConfirm}>
            {pending ? pendingLabel : confirmLabel}
          </Button>
        </div>
      }>
      <p id={descriptionId} className='text-[15px] leading-relaxed text-muted'>
        {description}
      </p>
      {confirmWord && (
        <div className='mt-4 flex flex-col gap-2'>
          <label htmlFor={wordInputId} className='text-sm font-semibold text-text'>
            Escribí «{confirmWord}» para confirmar
          </label>
          <input
            id={wordInputId}
            value={typedWord}
            onChange={(event) => setTypedWord(event.target.value)}
            disabled={pending}
            autoComplete='off'
            autoCapitalize='off'
            spellCheck={false}
            className='input-ring h-12 w-full rounded-xl border border-field-border bg-bg px-3.5 text-base text-text'
          />
        </div>
      )}
      {error && (
        <p role='alert' className='mt-3 text-sm text-danger'>
          {error}
        </p>
      )}
    </Sheet>
  );
}
