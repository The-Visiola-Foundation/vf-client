import { useState, type FormEvent } from 'react';
import { MIN_PASSWORD_LENGTH } from '../../lib/api/auth';
import { useChangeAuthenticatedPassword } from '../../queries/useSession';

interface ChangePasswordDialogProps {
  onClose: () => void;
  onSuccess: () => void;
}

const inputClassName =
  'w-full rounded-[7px] border border-line-2 bg-card px-3 py-2 text-[13px] text-ink outline-none focus:border-vf-blue focus:ring-2 focus:ring-vf-blue/15';

export function ChangePasswordDialog({ onClose, onSuccess }: ChangePasswordDialogProps) {
  const mutation = useChangeAuthenticatedPassword();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);

    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setValidationError(`New password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (newPassword !== confirmPassword) {
      setValidationError('The new passwords do not match.');
      return;
    }

    try {
      await mutation.mutateAsync({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onSuccess();
    } catch {
      // The mutation error is rendered below.
    }
  }

  function close() {
    if (mutation.isPending) return;
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    onClose();
  }

  function clearErrors() {
    setValidationError(null);
    if (mutation.isError) mutation.reset();
  }

  const errorMessage = validationError ?? (mutation.error instanceof Error ? mutation.error.message : null);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-password-title"
      aria-describedby="change-password-description"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') close();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
    >
      <section className="w-full max-w-110 rounded-card border border-line bg-card shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div>
            <h2 id="change-password-title" className="text-[17px] font-semibold text-ink">
              Change password
            </h2>
            <p id="change-password-description" className="mt-1 text-[12.5px] text-muted">
              Choose a new password with at least {MIN_PASSWORD_LENGTH} characters.
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            disabled={mutation.isPending}
            aria-label="Close dialog"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-paper hover:text-ink disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-4 px-5 py-5">
            {errorMessage ? (
              <p role="alert" className="rounded-[7px] border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-800">
                {errorMessage}
              </p>
            ) : null}

            <label className="block">
              <span className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                Current password
              </span>
              <input
                type="password"
                name="currentPassword"
                autoComplete="current-password"
                required
                autoFocus
                value={currentPassword}
                onChange={(event) => {
                  setCurrentPassword(event.target.value);
                  clearErrors();
                }}
                className={inputClassName}
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">New password</span>
              <input
                type="password"
                name="newPassword"
                autoComplete="new-password"
                minLength={MIN_PASSWORD_LENGTH}
                required
                value={newPassword}
                onChange={(event) => {
                  setNewPassword(event.target.value);
                  clearErrors();
                }}
                className={inputClassName}
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                Confirm new password
              </span>
              <input
                type="password"
                name="confirmPassword"
                autoComplete="new-password"
                minLength={MIN_PASSWORD_LENGTH}
                required
                value={confirmPassword}
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  clearErrors();
                }}
                className={inputClassName}
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 border-t border-line bg-paper px-5 py-3.5">
            <button
              type="button"
              onClick={close}
              disabled={mutation.isPending}
              className="rounded-[7px] border border-line-2 bg-card px-3.5 py-2 text-[12.5px] font-semibold text-ink-2 hover:border-ink disabled:cursor-wait disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="rounded-[7px] bg-vf-blue px-3.5 py-2 text-[12.5px] font-semibold text-white hover:brightness-95 disabled:cursor-wait disabled:opacity-60"
            >
              {mutation.isPending ? 'Changing…' : 'Update password'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}