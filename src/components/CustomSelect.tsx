import { useEffect, useRef, useState } from 'react';

export interface SelectOption {
  readonly value: string;
  readonly label: string;
  readonly subLabel?: string;
}

interface CustomSelectProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly options: readonly SelectOption[];
  readonly placeholder?: string;
  readonly disabled?: boolean;
  readonly required?: boolean;
  readonly className?: string;
}

export function CustomSelect({
  value,
  onChange,
  options,
  placeholder = '-- Pilih Opsi --',
  disabled = false,
  required = false,
  className = '',
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selectedOption = options.find((opt) => opt.value === value);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Hidden input untuk validasi HTML5 required jika dipakai di dalam <form> */}
      {required && (
        <input
          type="text"
          tabIndex={-1}
          required
          value={value}
          onChange={() => {}}
          className="sr-only"
          aria-hidden="true"
        />
      )}

      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl border text-left text-xs transition-all duration-150 ${
          disabled
            ? 'bg-ink-100 dark:bg-ink-800/70 border-ink-200 dark:border-ink-700 text-ink-400 cursor-not-allowed opacity-70'
            : open
              ? 'bg-white dark:bg-ink-800 border-brand-500 ring-2 ring-brand-500/20 text-ink-900 dark:text-ink-100 shadow-xs'
              : 'bg-white dark:bg-ink-800/90 border-ink-200/90 dark:border-ink-700 hover:border-ink-300 dark:hover:border-ink-600 text-ink-800 dark:text-ink-100'
        }`}
      >
        <span className="truncate font-medium">
          {selectedOption ? (
            selectedOption.label
          ) : (
            <span className="text-ink-400 dark:text-ink-500 font-normal">{placeholder}</span>
          )}
        </span>

        <svg
          className={`w-4 h-4 text-ink-400 dark:text-ink-500 shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180 text-brand-500' : ''
          }`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && !disabled && (
        <div
          role="listbox"
          className="absolute z-50 mt-1.5 w-full min-w-[180px] max-h-60 overflow-y-auto rounded-xl bg-white dark:bg-ink-800 border border-ink-200/90 dark:border-ink-700 shadow-xl shadow-ink-900/10 dark:shadow-black/40 py-1.5 animate-in fade-in zoom-in-95 duration-100"
        >
          {options.length === 0 ? (
            <div className="px-3.5 py-2.5 text-xs text-ink-400 dark:text-ink-500 text-center">
              Tidak ada pilihan tersedia
            </div>
          ) : (
            options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2 text-left text-xs transition-colors ${
                    isSelected
                      ? 'bg-brand-50/90 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 font-semibold'
                      : 'text-ink-700 dark:text-ink-200 hover:bg-ink-50 dark:hover:bg-ink-700/60'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate">{opt.label}</div>
                    {opt.subLabel && (
                      <div
                        className={`text-[10px] truncate mt-0.5 ${
                          isSelected
                            ? 'text-brand-600/80 dark:text-brand-400/80'
                            : 'text-ink-400 dark:text-ink-500'
                        }`}
                      >
                        {opt.subLabel}
                      </div>
                    )}
                  </div>

                  {isSelected && (
                    <svg
                      className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2.2}
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}