interface ToggleProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  tone?: 'blue' | 'danger' | 'safe';
  disabled?: boolean;
}

export function Toggle({
  checked,
  onChange,
  label,
  tone = 'blue',
  disabled = false,
}: ToggleProps) {
  const activeBg =
    tone === 'danger'
      ? 'bg-[#DC2626]'
      : tone === 'safe'
      ? 'bg-[#16A34A]'
      : 'bg-[#1E7CF2]';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E7CF2]/40 focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed ${
        checked ? activeBg : 'bg-slate-200'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-4.5 w-4.5 rounded-full bg-white shadow-sm transition-transform duration-150 ${
          checked ? 'translate-x-5.5' : 'translate-x-1'
        }`}
      />
    </button>
  );
}
