'use client';

type SwitchProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
};

export default function Switch({ checked, onChange, label, disabled }: SwitchProps) {
  return (
    <button
      type='button'
      role='switch'
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className='inline-flex h-11 w-12 shrink-0 items-center disabled:opacity-50'>
      <span
        aria-hidden='true'
        className={`relative h-7 w-12 rounded-full transition-colors motion-reduce:transition-none ${
          checked ? 'bg-button' : 'bg-border-strong'
        }`}>
        <span
          className={`absolute top-[3px] left-[3px] size-[22px] rounded-full bg-white transition-transform motion-reduce:transition-none ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  );
}
