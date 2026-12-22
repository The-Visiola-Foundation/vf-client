import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { firstAllowedPage, ROLES, type Role } from '../lib/access';
import {
  ApiError,
  BACKUP_CODE_PATTERN,
  demoEmailFor,
  logoUrl,
  MIN_PASSWORD_LENGTH,
  TOTP_CODE_PATTERN,
  type AuthResult,
  type TwoFactorSetupCompleted,
} from '../lib/api';
import {
  useChangePassword,
  useLogin,
  useSession,
  useStartTwoFactorSetup,
  useVerifyBackupCode,
  useVerifyTwoFactor,
  useVerifyTwoFactorSetup,
} from '../queries/useSession';
import type { AuthUser } from '../types/auth';
import { Notice } from '../components/ui/primitives';
import { AccessNoticeDialog, hasAcceptedAccessNotice } from '../components/AccessNotice';
import { SessionSplash } from './RequireAuth';

const isBackendConfigured= true

const inputClass =
  'w-full rounded-[7px] border border-line-2 bg-card px-2.5 py-[7px] text-[13px]';
const primaryButtonClass =
  'w-full rounded-[7px] border border-ink bg-ink px-[13px] py-2 text-[13px] font-semibold text-white hover:bg-black disabled:cursor-wait disabled:opacity-70';
const secondaryButtonClass =
  'mt-3 w-full rounded-[7px] border border-line-2 bg-card px-[13px] py-2 text-[12.5px] font-semibold text-ink-2 hover:border-ink disabled:opacity-60';

export function Login() {
  const session = useSession();
  const [flowActive, setFlowActive] = useState(false);

  if (session.isLoading) return <SessionSplash />;
  if (session.data && !flowActive) {
    return <Navigate to={`/${firstAllowedPage(session.data.role)}`} replace />;
  }
  return <LoginForm onFlowActiveChange={setFlowActive} />;
}

interface UiError {
  title: string;
  message: string;
}

function toUiError(err: unknown, fallbackTitle: string, fallbackMessage: string): UiError {
  const message =
    err instanceof ApiError
      ? err.message.trim()
      : err instanceof Error
        ? err.message.trim()
        : '';

  if (err instanceof ApiError && err.status === 429) {
    return {
      title: 'Too many attempts',
      message: message || 'Too many attempts. Please wait a few minutes and try again.',
    };
  }
  if (err instanceof ApiError && /expir/i.test(message)) {
    return {
      title: 'Verification expired',
      message: message || 'Your verification session has expired. Please sign in again.',
    };
  }
  return {
    title: fallbackTitle,
    message: message || fallbackMessage,
  };
}

function ErrorNotice({ error }: { error: UiError | null }) {
  if (!error) return null;
  return (
    <Notice variant="err" title={error.title}>
      <p>{error.message}</p>
    </Notice>
  );
}

function StepHeading({ children }: { children: string }) {
  return <h2 className="text-[18px] leading-tight">{children}</h2>;
}

type Step =
  | { kind: 'credentials' }
  | { kind: 'change-password'; passwordChangeToken: string }
  | { kind: 'setup-loading' }
  | { kind: 'setup'; setupToken: string; qrCodeDataUrl: string }
  | { kind: 'backup-codes'; backupCodes: string[]; user: AuthUser }
  | { kind: 'challenge'; challengeToken: string }
  | { kind: 'backup-code'; challengeToken: string };

function LoginForm({ onFlowActiveChange }: { onFlowActiveChange: (active: boolean) => void }) {
  const login = useLogin();
  const startSetup = useStartTwoFactorSetup();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [demoRole, setDemoRole] = useState<Role>('admin');
  const [accessAccepted, setAccessAccepted] = useState(hasAcceptedAccessNotice);
  const [step, setStep] = useState<Step>({ kind: 'credentials' });
  const [credentialsError, setCredentialsError] = useState<UiError | null>(null);

  useEffect(() => {
    // Keep the login flow mounted after the session cache updates so setup
    // backup codes can be shown before navigating into the app.
    onFlowActiveChange(true);
    return () => onFlowActiveChange(false);
  }, [onFlowActiveChange]);

  function navigateAfterLogin(user: AuthUser) {
    const from = (location.state as { from?: string } | null)?.from;
    const target =
      from && from.startsWith('/') ? from : `/${firstAllowedPage(user.role)}`;
    navigate(target, { replace: true });
  }

  function resetToCredentials() {
    setCredentialsError(null);
    setStep({ kind: 'credentials' });
  }

  async function beginSetup(setupToken: string) {
    setCredentialsError(null);
    setStep({ kind: 'setup-loading' });
    try {
      const res = await startSetup.mutateAsync(setupToken);
      setStep({ kind: 'setup', setupToken, qrCodeDataUrl: res.qrCodeDataUrl });
    } catch (err) {
      setStep({ kind: 'credentials' });
      setCredentialsError(
        toUiError(
          err,
          'Could not start authenticator setup',
          'Unable to start authenticator setup. Please try again.',
        ),
      );
    }
  }

  async function handleResult(result: AuthResult) {
    if (result.status === 'completed') {
      navigateAfterLogin(result.user);
      return;
    }

    const pending = result.pending;
    if (pending.kind === 'change-password') {
      setCredentialsError(null);
      setStep({
        kind: 'change-password',
        passwordChangeToken: pending.passwordChangeToken,
      });
    } else if (pending.kind === 'two-factor-setup') {
      await beginSetup(pending.setupToken);
    } else {
      setCredentialsError(null);
      setStep({ kind: 'challenge', challengeToken: pending.challengeToken });
    }
  }

  function handleSetupVerified(result: TwoFactorSetupCompleted) {
    setStep({
      kind: 'backup-codes',
      backupCodes: result.backupCodes,
      user: result.user,
    });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!accessAccepted || login.isPending) return;
    setCredentialsError(null);
    try {
      const result = await login.mutateAsync({
        input: { email, password },
        demoRole: isBackendConfigured ? undefined : demoRole,
      });
      await handleResult(result);
    } catch (err) {
      setCredentialsError(
        toUiError(err, 'Could not sign you in', 'Unable to sign in. Please try again.'),
      );
    }
  }

  return (
    <>
      {!accessAccepted ? (
        <AccessNoticeDialog onAccept={() => setAccessAccepted(true)} />
      ) : null}
      <div
        className="flex min-h-screen items-center justify-center bg-paper px-4 py-10"
        aria-hidden={!accessAccepted}
      >
        <div className="w-full max-w-110">
          <div className="mb-6 flex justify-center items-center gap-3">
            <img src={logoUrl} alt="The Visiola Foundation" className="block h-12 w-auto" />
          </div>
          <div className="rounded-card border border-line bg-card p-6">
            {step.kind === 'credentials' ? (
              <form onSubmit={onSubmit} className="mt-5 space-y-3.5" noValidate>
                <label className="block">
                  <span className="mb-1.5 block text-[12.5px] font-semibold">Email</span>
                  <input
                    type="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@visiola.org"
                    className={inputClass}
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-[12.5px] font-semibold">Password</span>
                  <input
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className={inputClass}
                  />
                </label>

                {!isBackendConfigured ? (
                  <fieldset>
                    <legend className="mb-1.5 text-[12.5px] font-semibold">
                      Demo role <span className="font-normal text-muted">(no backend yet)</span>
                    </legend>
                    <div className="flex flex-wrap gap-2">
                      {ROLES.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          aria-pressed={demoRole === r.id}
                          onClick={() => {
                            setDemoRole(r.id);
                            setEmail(demoEmailFor(r.id));
                          }}
                          className={`rounded-full border border-line-2 bg-card px-3 py-1.5 text-[12.5px] font-semibold text-ink-2 ${
                            demoRole === r.id ? 'border-ink bg-ink text-white' : ''
                          }`}
                        >
                          {r.label}
                        </button>
                      ))}
                    </div>
                    <p className="mt-2 text-[12px] text-muted">
                      Any password works. When the backend goes live this picker disappears
                      and the server assigns your role.
                    </p>
                  </fieldset>
                ) : null}

                <ErrorNotice error={credentialsError} />

                <button
                  type="submit"
                  disabled={login.isPending}
                  className={primaryButtonClass}
                >
                  {login.isPending ? 'Signing in…' : 'Sign in'}
                </button>
              </form>
            ) : null}

            {step.kind === 'change-password' ? (
              <ChangePasswordForm
                passwordChangeToken={step.passwordChangeToken}
                onResult={handleResult}
                onStartOver={resetToCredentials}
              />
            ) : null}

            {step.kind === 'setup-loading' ? (
              <div role="status" aria-live="polite" aria-busy="true" className="py-6 text-center">
                <p className="text-[13.5px] text-ink-2">Preparing authenticator setup…</p>
              </div>
            ) : null}

            {step.kind === 'setup' ? (
              <TwoFactorSetupForm
                setupToken={step.setupToken}
                qrCodeDataUrl={step.qrCodeDataUrl}
                onVerified={handleSetupVerified}
                onStartOver={resetToCredentials}
              />
            ) : null}

            {step.kind === 'backup-codes' ? (
              <BackupCodesStep
                backupCodes={step.backupCodes}
                onContinue={() => navigateAfterLogin(step.user)}
              />
            ) : null}

            {step.kind === 'challenge' ? (
              <TwoFactorChallengeForm
                challengeToken={step.challengeToken}
                onResult={handleResult}
                onUseBackupCode={() =>
                  setStep({ kind: 'backup-code', challengeToken: step.challengeToken })
                }
                onStartOver={resetToCredentials}
              />
            ) : null}

            {step.kind === 'backup-code' ? (
              <BackupCodeForm
                challengeToken={step.challengeToken}
                onResult={handleResult}
                onUseAuthenticator={() =>
                  setStep({ kind: 'challenge', challengeToken: step.challengeToken })
                }
                onStartOver={resetToCredentials}
              />
            ) : null}
          </div>
          <p className="mt-4 text-center text-[12px] text-muted">
            The Visiola Foundation · Management Information System
          </p>
        </div>
      </div>
    </>
  );
}

/* ── Password change ────────────────────────────────────────────────────── */

function ChangePasswordForm({
  passwordChangeToken,
  onResult,
  onStartOver,
}: {
  passwordChangeToken: string;
  onResult: (result: AuthResult) => Promise<void>;
  onStartOver: () => void;
}) {
  const mutation = useChangePassword();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<UiError | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (mutation.isPending) return;
    setError(null);

    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setError({
        title: 'Password too short',
        message: `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setError({
        title: 'Passwords do not match',
        message: 'Enter the same password in both fields.',
      });
      return;
    }

    try {
      const result = await mutation.mutateAsync({
        passwordChangeToken,
        newPassword,
      });
      await onResult(result);
    } catch (err) {
      setError(
        toUiError(
          err,
          'Could not change your password',
          'Unable to change your password. Please try again.',
        ),
      );
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-2 space-y-3.5" noValidate>
      <StepHeading>Set a new password</StepHeading>
      <p className="text-[13px] text-muted">
        Your temporary password must be replaced before you can continue. Use at least{' '}
        {MIN_PASSWORD_LENGTH} characters.
      </p>
      <label className="block">
        <span className="mb-1.5 block text-[12.5px] font-semibold">New password</span>
        <input
          type="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className={inputClass}
        />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-[12.5px] font-semibold">Confirm new password</span>
        <input
          type="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          className={inputClass}
        />
      </label>
      <ErrorNotice error={error} />
      <button type="submit" disabled={mutation.isPending} className={primaryButtonClass}>
        {mutation.isPending ? 'Updating password…' : 'Change password and continue'}
      </button>
      <button type="button" onClick={onStartOver} className={secondaryButtonClass}>
        Start over
      </button>
    </form>
  );
}

/* ── Authenticator setup ────────────────────────────────────────────────── */

function TwoFactorSetupForm({
  setupToken,
  qrCodeDataUrl,
  onVerified,
  onStartOver,
}: {
  setupToken: string;
  qrCodeDataUrl: string;
  onVerified: (result: TwoFactorSetupCompleted) => void;
  onStartOver: () => void;
}) {
  const mutation = useVerifyTwoFactorSetup();
  const [code, setCode] = useState('');
  const [error, setError] = useState<UiError | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (mutation.isPending) return;
    setError(null);

    if (!TOTP_CODE_PATTERN.test(code)) {
      setError({
        title: 'Invalid code',
        message: 'Enter the 6-digit code from your authenticator app.',
      });
      return;
    }

    try {
      const result = await mutation.mutateAsync({ setupToken, code });
      onVerified(result);
    } catch (err) {
      setError(
        toUiError(
          err,
          'Invalid code',
          'That code could not be verified. Check your authenticator app and try again.',
        ),
      );
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-2 space-y-3.5" noValidate>
      <StepHeading>Set up two-factor authentication</StepHeading>
      <p className="text-[13px] text-muted">
        Scan this QR code with your authenticator app, then enter the 6-digit code it
        shows. This step expires after five minutes.
      </p>
      <img
        src={qrCodeDataUrl}
        alt="QR code for authenticator setup"
        className="mx-auto h-48 w-48 rounded-[7px] border border-line bg-white p-2 object-contain"
      />
      <label className="block">
        <span className="mb-1.5 block text-[12.5px] font-semibold">Authenticator code</span>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          required
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="123456"
          className={inputClass}
        />
      </label>
      <ErrorNotice error={error} />
      <button type="submit" disabled={mutation.isPending} className={primaryButtonClass}>
        {mutation.isPending ? 'Verifying…' : 'Verify and enable'}
      </button>
      <button type="button" onClick={onStartOver} className={secondaryButtonClass}>
        Start over
      </button>
    </form>
  );
}

/* ── One-time backup codes ──────────────────────────────────────────────── */

function BackupCodesStep({
  backupCodes,
  onContinue,
}: {
  backupCodes: string[];
  onContinue: () => void;
}) {
  return (
    <div className="mt-2 space-y-3.5">
      <StepHeading>Save your backup codes</StepHeading>
      <Notice variant="warn" title="Shown only once">
        <p>
          Store these single-use recovery codes somewhere safe. Each code works once, and
          they will not be shown again.
        </p>
      </Notice>
      {backupCodes.length > 0 ? (
        <ul
          aria-label="Backup codes"
          className="grid grid-cols-2 gap-2 rounded-[7px] border border-line bg-paper p-3 font-mono text-[13px]"
        >
          {backupCodes.map((code) => (
            <li key={code} className="select-all">
              {code}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-muted">
          No backup codes were returned. You can generate new ones after signing in.
        </p>
      )}
      <button type="button" onClick={onContinue} className={primaryButtonClass}>
        I&apos;ve saved these codes — continue
      </button>
    </div>
  );
}

/* ── TOTP challenge ─────────────────────────────────────────────────────── */

function TwoFactorChallengeForm({
  challengeToken,
  onResult,
  onUseBackupCode,
  onStartOver,
}: {
  challengeToken: string;
  onResult: (result: AuthResult) => Promise<void>;
  onUseBackupCode: () => void;
  onStartOver: () => void;
}) {
  const mutation = useVerifyTwoFactor();
  const [code, setCode] = useState('');
  const [error, setError] = useState<UiError | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (mutation.isPending) return;
    setError(null);

    if (!TOTP_CODE_PATTERN.test(code)) {
      setError({
        title: 'Invalid code',
        message: 'Enter the 6-digit code from your authenticator app.',
      });
      return;
    }

    try {
      const result = await mutation.mutateAsync({ challengeToken, code });
      await onResult(result);
    } catch (err) {
      setError(
        toUiError(
          err,
          'Invalid code',
          'That code is not valid. Check your authenticator app and try again.',
        ),
      );
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-2 space-y-3.5" noValidate>
      <StepHeading>Two-factor authentication</StepHeading>
      <p className="text-[13px] text-muted">
        Enter the 6-digit code from your authenticator app. Codes expire after five
        minutes.
      </p>
      <label className="block">
        <span className="mb-1.5 block text-[12.5px] font-semibold">Authenticator code</span>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          required
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="123456"
          className={inputClass}
        />
      </label>
      <ErrorNotice error={error} />
      <button type="submit" disabled={mutation.isPending} className={primaryButtonClass}>
        {mutation.isPending ? 'Verifying…' : 'Verify'}
      </button>
      <button type="button" onClick={onUseBackupCode} className={secondaryButtonClass}>
        Use a backup code instead
      </button>
      <button type="button" onClick={onStartOver} className={secondaryButtonClass}>
        Start over
      </button>
    </form>
  );
}

/* ── Backup-code challenge ──────────────────────────────────────────────── */

function BackupCodeForm({
  challengeToken,
  onResult,
  onUseAuthenticator,
  onStartOver,
}: {
  challengeToken: string;
  onResult: (result: AuthResult) => Promise<void>;
  onUseAuthenticator: () => void;
  onStartOver: () => void;
}) {
  const mutation = useVerifyBackupCode();
  const [backupCode, setBackupCode] = useState('');
  const [error, setError] = useState<UiError | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (mutation.isPending) return;
    setError(null);

    const normalized = backupCode.trim();
    if (!BACKUP_CODE_PATTERN.test(normalized)) {
      setError({
        title: 'Invalid backup code',
        message: 'Enter a 20-character backup code.',
      });
      return;
    }

    try {
      const result = await mutation.mutateAsync({
        challengeToken,
        backupCode: normalized,
      });
      await onResult(result);
    } catch (err) {
      setError(
        toUiError(
          err,
          'Invalid backup code',
          'That backup code could not be verified. Check it and try again.',
        ),
      );
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-2 space-y-3.5" noValidate>
      <StepHeading>Use a backup code</StepHeading>
      <p className="text-[13px] text-muted">
        Enter one of your single-use 20-character backup codes.
      </p>
      <label className="block">
        <span className="mb-1.5 block text-[12.5px] font-semibold">Backup code</span>
        <input
          type="text"
          autoComplete="off"
          spellCheck={false}
          maxLength={20}
          required
          value={backupCode}
          onChange={(e) => setBackupCode(e.target.value)}
          placeholder="20-character code"
          className={`${inputClass} font-mono`}
        />
      </label>
      <ErrorNotice error={error} />
      <button type="submit" disabled={mutation.isPending} className={primaryButtonClass}>
        {mutation.isPending ? 'Verifying…' : 'Verify backup code'}
      </button>
      <button type="button" onClick={onUseAuthenticator} className={secondaryButtonClass}>
        Use authenticator app instead
      </button>
      <button type="button" onClick={onStartOver} className={secondaryButtonClass}>
        Start over
      </button>
    </form>
  );
}
