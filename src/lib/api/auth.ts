/**
 * Auth resource.
 *
 * Backend flow: `POST /auth/login` may stop at mandatory password change,
 * TOTP enrolment, or a TOTP challenge. Those intermediate responses carry
 * short-lived in-memory tokens and do NOT create a session. Only a completed
 * response (user + access/refresh tokens) establishes the session.
 *
 *   POST /auth/login                  { email, password } -> pending | completed
 *   POST /auth/change-password        { passwordChangeToken, newPassword } -> pending | completed
 *   POST /auth/2fa/setup              { setupToken } -> { qrCodeDataUrl }
 *   POST /auth/2fa/verify-setup       { setupToken, code } -> completed + backupCodes
 *   POST /auth/2fa/verify             { challengeToken, code } -> completed
 *   POST /auth/2fa/verify-backup      { challengeToken, backupCode } -> completed
 *   GET  /auth/me                     -> { email, name, role } (Bearer token)
 *   POST /auth/logout                 -> 204 (best-effort on sign-out)
 *
 * UI-only mode (no `VITE_API_BASE_URL`): demo sign-in against three built-in
 * personas, so the login page, role menus and guards can still be exercised
 * with no backend. Demo mode never calls the 2FA endpoints.
 */
import type { AuthUser, LoginInput } from '../../types/auth';
import type {
  AuthenticatedPasswordChangeDto,
  BackendUser,
  CompletedAuthResponse,
  TwoFactorSetupResponse,
  TwoFactorVerifySetupResponse,
} from '../../types/backend';
import { roleLabel, type Role } from '../access';
import { isBackendConfigured } from './config';
import {
  api,
  ApiError,
  clearAuthTokens,
  getAuthToken,
  setAuthTokens,
} from './client';

const SESSION_KEY = 'vf-mis.session';

export const MIN_PASSWORD_LENGTH = 12;
export const TOTP_CODE_PATTERN = /^\d{6}$/;
export const BACKUP_CODE_PATTERN = /^[0-9a-fA-F]{20}$/;

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Demo directory used only while there is no backend. */
const DEMO_USERS: Record<Role, { email: string; name: string }> = {
  admin: { email: 'technical.admin@visiola.local', name: 'Technical admin (demo)' },
  owner: { email: 'owner@visiola.local', name: 'Owner (demo)' },
  user_admin: { email: 'security.admin@visiola.local', name: 'User administrator (demo)' },
  impact_editor: { email: 'impact.editor@visiola.local', name: 'Impact data editor (demo)' },
  key_staff: { email: 'key.staff@visiola.local', name: 'Key staff (demo)' },
  staff: { email: 'programme.staff@visiola.local', name: 'Programme staff (demo)' },
  board: { email: 'board@visiola.local', name: 'Board member (demo)' },
};

export function demoUserFor(role: Role): AuthUser {
  const d = DEMO_USERS[role];
  return { email: d.email, name: d.name, role };
}

export function demoEmailFor(role: Role): string {
  return DEMO_USERS[role].email;
}

export function normalizeRole(value: unknown): Role {
  const raw = String(value ?? '').trim().toLowerCase();
  if (raw === 'admin') return 'admin';
  if (raw === 'owner') return 'owner';
  if (raw === 'user_admin') return 'user_admin';
  if (raw === 'impact_editor') return 'impact_editor';
  if (raw === 'key_staff') return 'key_staff';
  if (raw === 'board') return 'board';
  if (raw === 'programme_staff' || raw === 'staff') return 'staff';
  return 'staff';
}

function readStoredSession(): AuthUser | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (typeof parsed.email === 'string') {
      const role = normalizeRole(parsed.role);
      return {
        email: parsed.email,
        name: typeof parsed.name === 'string' ? parsed.name : parsed.email,
        role,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredSession(user: AuthUser | null) {
  try {
    if (user) sessionStorage.setItem(SESSION_KEY, JSON.stringify(user));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* storage unavailable — session still lives in the query cache */
  }
}

/* ── Pending / completed login results ──────────────────────────────────── */

/** Transient state for an unfinished login — never persisted to storage. */
export type PendingAuth =
  | { kind: 'change-password'; passwordChangeToken: string }
  | { kind: 'two-factor-setup'; setupToken: string }
  | { kind: 'two-factor-challenge'; challengeToken: string };

export type AuthResult =
  | { status: 'pending'; pending: PendingAuth }
  | { status: 'completed'; user: AuthUser };

export interface TwoFactorSetupStart {
  qrCodeDataUrl: string;
}

export interface TwoFactorSetupCompleted {
  user: AuthUser;
  backupCodes: string[];
}

/**
 * Establish the session. ONLY call this with a completed backend response
 * that includes real access + refresh tokens and a user.
 */
async function completeLogin(
  raw: Record<string, unknown>,
  fallbackEmail = '',
): Promise<AuthUser> {
  const accessToken =
    typeof raw.accessToken === 'string'
      ? raw.accessToken
      : typeof raw.token === 'string'
        ? raw.token
        : null;
  const refreshToken = typeof raw.refreshToken === 'string' ? raw.refreshToken : null;

  if (!accessToken || !refreshToken) {
    throw new ApiError('The server did not return authentication tokens.', 502);
  }

  let backendUser =
    raw.user && typeof raw.user === 'object' ? (raw.user as Partial<BackendUser>) : undefined;

  if (!backendUser || typeof backendUser.email !== 'string' || !backendUser.email) {
    try {
      backendUser = await api.get<BackendUser>('/auth/me');
    } catch {
      if (!fallbackEmail) {
        throw new ApiError('The server did not return account details.', 502);
      }
      backendUser = { id: fallbackEmail, name: fallbackEmail, email: fallbackEmail, role: 'staff' };
    }
  }

  const user: AuthUser = {
    email: backendUser.email ?? fallbackEmail,
    name: backendUser.name ?? backendUser.email ?? fallbackEmail,
    role: normalizeRole(backendUser.role),
  };

  setAuthTokens(accessToken, refreshToken);
  writeStoredSession(user);
  return user;
}

/** Classify a login/change-password/verify response without treating pending states as sessions. */
async function resolveAuthResponse(raw: unknown, fallbackEmail = ''): Promise<AuthResult> {
  if (!raw || typeof raw !== 'object') {
    throw new ApiError('Unexpected response from the server.', 502);
  }
  const r = raw as Record<string, unknown>;

  if (r.passwordChangeRequired === true) {
    if (typeof r.passwordChangeToken !== 'string' || !r.passwordChangeToken) {
      throw new ApiError('The server did not return a password-change token.', 502);
    }
    return {
      status: 'pending',
      pending: { kind: 'change-password', passwordChangeToken: r.passwordChangeToken },
    };
  }

  if (r.twoFactorSetupRequired === true) {
    if (typeof r.setupToken !== 'string' || !r.setupToken) {
      throw new ApiError('The server did not return a setup token.', 502);
    }
    return {
      status: 'pending',
      pending: { kind: 'two-factor-setup', setupToken: r.setupToken },
    };
  }

  if (r.twoFactorRequired === true) {
    if (typeof r.challengeToken !== 'string' || !r.challengeToken) {
      throw new ApiError('The server did not return a challenge token.', 502);
    }
    return {
      status: 'pending',
      pending: { kind: 'two-factor-challenge', challengeToken: r.challengeToken },
    };
  }

  if (r.user !== undefined && (typeof r.accessToken === 'string' || typeof r.token === 'string')) {
    const user = await completeLogin(r, fallbackEmail);
    return { status: 'completed', user };
  }

  throw new ApiError('Unexpected response from the server.', 502);
}

/* ── Auth calls ─────────────────────────────────────────────────────────── */

/**
 * Sign in. UI-only: accepts any password (min 1 char) for one of the demo
 * emails, or an explicit demo role from the login form. Backend: returns a
 * pending password-change / 2FA step until the backend issues a real session.
 */
export async function login(input: LoginInput, demoRole?: Role): Promise<AuthResult> {
  const email = input.email.trim();
  if (!email || !input.password) {
    throw new ApiError('Enter your email and password.', 400);
  }

  if (!isBackendConfigured) {
    await delay(600); // keep the loading state honest in demos
    if (demoRole) {
      const user: AuthUser = { ...demoUserFor(demoRole), email };
      setAuthTokens('demo-token', 'demo-refresh-token');
      writeStoredSession(user);
      return { status: 'completed', user };
    }
    const match = (Object.keys(DEMO_USERS) as Role[]).find(
      (r) => DEMO_USERS[r].email.toLowerCase() === email.toLowerCase(),
    );
    if (!match) {
      throw new ApiError(
        'Unknown demo account. Use one of the demo emails shown on this page.',
        401,
      );
    }
    const user: AuthUser = { ...demoUserFor(match), email };
    setAuthTokens('demo-token', 'demo-refresh-token');
    writeStoredSession(user);
    return { status: 'completed', user };
  }

  const res = await api.post<unknown>('/auth/login', {
    email,
    password: input.password,
  });
  return resolveAuthResponse(res, email);
}

/** Finish a mandatory password change and continue the login flow. */
export async function changePassword(input: {
  passwordChangeToken: string;
  newPassword: string;
}): Promise<AuthResult> {
  if (input.newPassword.length < MIN_PASSWORD_LENGTH) {
    throw new ApiError(
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
      400,
      undefined,
      'weak_password',
    );
  }
  const res = await api.post<unknown>('/auth/change-password', {
    passwordChangeToken: input.passwordChangeToken,
    newPassword: input.newPassword,
  });
  return resolveAuthResponse(res);
}

/** Change the password from an authenticated, MFA-verified session. */
export async function changeAuthenticatedPassword(
  input: AuthenticatedPasswordChangeDto,
): Promise<void> {
  if (!input.currentPassword) {
    throw new ApiError('Enter your current password.', 400);
  }
  if (input.newPassword.length < MIN_PASSWORD_LENGTH) {
    throw new ApiError(
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
      400,
      undefined,
      'weak_password',
    );
  }
  await api.patch<unknown>('/auth/password', input);
}

/** Fetch the authenticator QR code for a pending setup token. */
export async function startTwoFactorSetup(setupToken: string): Promise<TwoFactorSetupStart> {
  const res = await api.post<TwoFactorSetupResponse>('/auth/2fa/setup', { setupToken });
  if (!res || typeof res.qrCodeDataUrl !== 'string' || !res.qrCodeDataUrl) {
    throw new ApiError('The server did not return a QR code.', 502);
  }
  return { qrCodeDataUrl: res.qrCodeDataUrl };
}

/** Verify a new authenticator and establish the session; returns one-time backup codes. */
export async function verifyTwoFactorSetup(
  setupToken: string,
  code: string,
): Promise<TwoFactorSetupCompleted> {
  if (!TOTP_CODE_PATTERN.test(code)) {
    throw new ApiError('Enter the 6-digit code from your authenticator app.', 400);
  }
  const res = await api.post<TwoFactorVerifySetupResponse>('/auth/2fa/verify-setup', {
    setupToken,
    code,
  });
  if (!res || typeof res !== 'object') {
    throw new ApiError('Unexpected response from the server.', 502);
  }
  const user = await completeLogin(res as unknown as Record<string, unknown>);
  const backupCodes = Array.isArray(res.backupCodes)
    ? res.backupCodes.filter((c): c is string => typeof c === 'string')
    : [];
  return { user, backupCodes };
}

/** Verify a TOTP challenge code and establish the session. */
export async function verifyTwoFactor(challengeToken: string, code: string): Promise<AuthResult> {
  if (!TOTP_CODE_PATTERN.test(code)) {
    throw new ApiError('Enter the 6-digit code from your authenticator app.', 400);
  }
  const res = await api.post<unknown>('/auth/2fa/verify', { challengeToken, code });
  return resolveAuthResponse(res);
}

/** Verify a single-use backup code and establish the session. */
export async function verifyTwoFactorBackup(
  challengeToken: string,
  backupCode: string,
): Promise<AuthResult> {
  const normalized = backupCode.trim();
  if (!BACKUP_CODE_PATTERN.test(normalized)) {
    throw new ApiError('Enter a 20-character backup code.', 400);
  }
  const res = await api.post<unknown>('/auth/2fa/verify-backup', {
    challengeToken,
    backupCode: normalized,
  });
  return resolveAuthResponse(res);
}

/**
 * Restore the session on load. UI-only: the stored demo user. Backend: the
 * stored user, revalidated against `GET /auth/me` when a token exists.
 */
export async function restoreSession(): Promise<AuthUser | null> {
  const stored = readStoredSession();
  if (!isBackendConfigured) {
    if (!stored) {
      const token = getAuthToken();
      if (token) clearAuthTokens();
      return null;
    }
    return stored;
  }

  const token = getAuthToken();
  if (!stored || !token) {
    clearAuthTokens();
    writeStoredSession(null);
    return null;
  }

  try {
    const me = await api.get<{ email?: string; name?: string; role?: string }>('/auth/me');
    const normalized = {
      email: me?.email ?? stored.email,
      name: me?.name ?? stored.name,
      role: normalizeRole(me?.role ?? stored.role),
    };
    if (!normalized.email) return null;
    writeStoredSession(normalized);
    return normalized;
  } catch (err) {
    // A 401 here means the access token expired and the refresh path inside
    // executeRequest already failed (refresh token rejected or missing).
    // Tokens were already cleared + listeners notified by that path.
    // Network / 5xx errors: keep tokens intact — the user can retry later.
    if (err instanceof ApiError && err.status === 401) {
      clearAuthTokens();
    }
    writeStoredSession(null);
    return null;
  }
}

/** Sign out: tell the server (best-effort), then drop token + stored session. */
export async function logout(): Promise<void> {
  if (isBackendConfigured) {
    try {
      await api.post<void>('/auth/logout');
    } catch {
      /* signing out locally is what matters — a dead token is harmless */
    }
  }
  clearLocalSession();
}

/** Clear this browser's credentials and persisted session without an API call. */
export function clearLocalSession(): void {
  clearAuthTokens();
  writeStoredSession(null);
}

export function sessionRoleLabel(user: AuthUser): string {
  return `${user.name} · ${roleLabel(user.role)}`;
}

/** Exported for tests/type guards: true when the payload is a completed session. */
export function isCompletedAuthResponse(raw: unknown): raw is CompletedAuthResponse {
  return (
    !!raw &&
    typeof raw === 'object' &&
    'accessToken' in raw &&
    'refreshToken' in raw &&
    'user' in raw
  );
}
