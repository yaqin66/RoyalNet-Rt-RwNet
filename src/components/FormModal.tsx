import { useEffect, type ReactNode } from 'react';

export interface FormModalProps {
  readonly open: boolean;
  readonly title: string;
  readonly subtitle?: string;
  readonly maxWidthClass?: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

export function FormModal({
  open,
  title,
  subtitle,
  maxWidthClass = 'max-w-lg',
  onClose,
  children,
}: FormModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-900/45 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="form-modal-title"
    >
      <div
        className={`w-full ${maxWidthClass} surface p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-ink-100 dark:border-ink-700/80 pb-3.5">
          <div>
            <h3
              id="form-modal-title"
              className="text-sm font-semibold text-ink-800 dark:text-ink-100 flex items-center gap-2"
            >
              <span className="w-2 h-2 rounded-full bg-brand-500 shrink-0" />
              <span>{title}</span>
            </h3>
            {subtitle && (
              <p className="text-[11px] text-ink-400 dark:text-ink-500 mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-ink-400 hover:text-ink-700 hover:bg-ink-100 dark:hover:text-ink-200 dark:hover:bg-ink-700 transition shrink-0"
          >
            ✕
          </button>
        </div>

        {children}
      </div>
    </div>
  );
}