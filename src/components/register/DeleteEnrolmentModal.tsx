import { useEffect, useId } from 'react';
import { Notice } from '../ui/primitives';

interface DeleteEnrolmentModalProps {
  title: string;
  description: string;
  pending: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteEnrolmentModal({
  title,
  description,
  pending,
  error,
  onCancel,
  onConfirm,
}: DeleteEnrolmentModalProps) {
  const titleId = useId();

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !pending) onCancel();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel, pending]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-60 flex items-center justify-center bg-black/60 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !pending) onCancel();
      }}
    >
      <div className="w-full max-w-md rounded-card border border-line bg-card shadow-xl">
        <div className="border-b border-line px-5 py-4">
          <h2 id={titleId} className="text-[16px] font-semibold text-ink">{title}</h2>
        </div>
        <div className="px-5 py-5">
          <p className="text-[13px] leading-6 text-ink-2">{description}</p>
          {error && (
            <div className="mt-4">
              <Notice variant="err" title="Delete failed">
                <p>{error}</p>
              </Notice>
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-line bg-paper px-5 py-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={pending}
            className="rounded-[7px] border border-line-2 bg-card px-3.5 py-2 text-[12px] font-semibold text-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={pending}
            className="rounded-[7px] bg-vf-red px-4 py-2 text-[12px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}
