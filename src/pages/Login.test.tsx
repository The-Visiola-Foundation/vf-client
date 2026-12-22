import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Login } from './Login';
import { RequireAuth } from './RequireAuth';
import { clearAuthTokens } from '../lib/api/client';
import { ACCESS_NOTICE_STORAGE_KEY } from '../components/AccessNotice';

vi.mock('../lib/api/config', () => ({
  API_BASE_URL: 'http://api.test',
  isBackendConfigured: true,
  SKIP_AUTH: false,
  isAuthRequired: true,
}));

type MockResponse = { status?: number; body?: unknown };
type Handler = (body: Record<string, unknown>) => MockResponse | Promise<MockResponse>;

interface FetchCall {
  key: string;
  body: Record<string, unknown> | undefined;
}

function installFetch(routes: Record<string, Handler>) {
  const calls: FetchCall[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const key = `${(init?.method ?? 'GET').toUpperCase()} ${url.pathname}`;
    const rawBody = typeof init?.body === 'string' ? init.body : undefined;
    const body = rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : undefined;
    calls.push({ key, body });

    const handler = routes[key];
    if (!handler) throw new Error(`Unexpected request: ${key}`);
    const result = await handler(body ?? {});
    const status = result.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => result.body ?? {},
    } as unknown as Response;
  });
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, calls };
}

function renderApp(initialEntry = '/login') {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity, gcTime: Infinity },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/overview"
            element={
              <RequireAuth>
                <div>Protected overview</div>
              </RequireAuth>
            }
          />
          <Route
            path="/board"
            element={
              <RequireAuth>
                <div>Protected board</div>
              </RequireAuth>
            }
          />
          <Route path="*" element={<div>Fallback route</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const completedUser = {
  id: 'u-1',
  name: 'Ada Admin',
  email: 'ada@example.com',
  role: 'admin',
};

beforeEach(() => {
  sessionStorage.clear();
  clearAuthTokens();
  sessionStorage.setItem(ACCESS_NOTICE_STORAGE_KEY, 'true');
});

afterEach(() => {
  cleanup();
  clearAuthTokens();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe('Login auth flow', () => {
  it('leaves the session unset when login returns a pending password-change step', async () => {
    installFetch({
      'POST /auth/login': () => ({
        body: { passwordChangeRequired: true, passwordChangeToken: 'pc-token' },
      }),
    });
    const user = userEvent.setup();
    renderApp('/overview');

    await user.type(await screen.findByLabelText(/^email$/i), 'ada@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'temporary-pass');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(
      await screen.findByRole('heading', { name: /set a new password/i }),
    ).not.toBeNull();
    expect(screen.queryByText('Protected overview')).toBeNull();
    expect(sessionStorage.getItem('vf-mis.token')).toBeNull();
    expect(sessionStorage.getItem('vf-mis.refresh-token')).toBeNull();
    expect(sessionStorage.getItem('vf-mis.session')).toBeNull();
    expect(Array.from({ length: sessionStorage.length }, (_, i) => sessionStorage.getItem(sessionStorage.key(i)!)))
      .not.toContain('pc-token');
  });

  it('validates new passwords and reports expired password-change tokens', async () => {
    const routes: Record<string, Handler> = {
      'POST /auth/login': () => ({
        body: { passwordChangeRequired: true, passwordChangeToken: 'pc-token' },
      }),
      'POST /auth/change-password': () => ({
        status: 401,
        body: { message: 'Password change token expired' },
      }),
    };
    const { calls } = installFetch(routes);
    const user = userEvent.setup();
    renderApp('/login');

    await user.type(await screen.findByLabelText(/^email$/i), 'ada@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'temporary-pass');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    await screen.findByRole('heading', { name: /set a new password/i });

    await user.type(screen.getByLabelText(/^new password$/i), 'short-pass');
    await user.type(screen.getByLabelText(/^confirm new password$/i), 'short-pass');
    await user.click(screen.getByRole('button', { name: /change password and continue/i }));

    expect(await screen.findByText(/password too short/i)).not.toBeNull();
    expect(calls.some((c) => c.key === 'POST /auth/change-password')).toBe(false);

    await user.clear(screen.getByLabelText(/^new password$/i));
    await user.type(screen.getByLabelText(/^new password$/i), 'a-very-long-new-password');
    await user.clear(screen.getByLabelText(/^confirm new password$/i));
    await user.type(screen.getByLabelText(/^confirm new password$/i), 'a-very-long-new-password');
    await user.click(screen.getByRole('button', { name: /change password and continue/i }));

    expect(await screen.findByText(/verification expired/i)).not.toBeNull();
    expect(screen.getByText(/password change token expired/i)).not.toBeNull();
    expect(sessionStorage.getItem('vf-mis.token')).toBeNull();
  });

  it('continues after password change through QR setup and one-time backup codes', async () => {
    const { calls } = installFetch({
      'POST /auth/login': () => ({
        body: { passwordChangeRequired: true, passwordChangeToken: 'pc-token' },
      }),
      'POST /auth/change-password': () => ({
        body: { twoFactorSetupRequired: true, setupToken: 'setup-token' },
      }),
      'POST /auth/2fa/setup': () => ({
        body: { qrCodeDataUrl: 'data:image/png;base64,QRCODE' },
      }),
      'POST /auth/2fa/verify-setup': () => ({
        body: {
          user: completedUser,
          accessToken: 'access-1',
          refreshToken: 'refresh-1',
          backupCodes: ['0123456789abcdef0123', 'fedcba98765432100123'],
        },
      }),
    });
    const user = userEvent.setup();
    renderApp('/login');

    await user.type(await screen.findByLabelText(/^email$/i), 'ada@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'temporary-pass');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    await screen.findByRole('heading', { name: /set a new password/i });

    await user.type(screen.getByLabelText(/^new password$/i), 'a-very-long-new-password');
    await user.type(screen.getByLabelText(/^confirm new password$/i), 'a-very-long-new-password');
    await user.click(screen.getByRole('button', { name: /change password and continue/i }));

    const qr = await screen.findByAltText(/qr code for authenticator setup/i);
    expect(qr.getAttribute('src')).toBe('data:image/png;base64,QRCODE');

    // Pending tokens never enter storage.
    const storedBeforeVerify = Array.from(
      { length: sessionStorage.length },
      (_, i) => sessionStorage.getItem(sessionStorage.key(i)!),
    );
    expect(storedBeforeVerify.join(' ')).not.toContain('pc-token');
    expect(storedBeforeVerify.join(' ')).not.toContain('setup-token');
    expect(sessionStorage.getItem('vf-mis.token')).toBeNull();

    await user.type(screen.getByLabelText(/authenticator code/i), '123456');
    await user.click(screen.getByRole('button', { name: /verify and enable/i }));

    expect(await screen.findByRole('heading', { name: /save your backup codes/i })).not.toBeNull();
    expect(screen.getByText('0123456789abcdef0123')).not.toBeNull();
    expect(screen.getByText('fedcba98765432100123')).not.toBeNull();
    expect(screen.queryByText('Protected overview')).toBeNull();

    await user.click(screen.getByRole('button', { name: /saved these codes/i }));
    expect(await screen.findByText('Protected overview')).not.toBeNull();

    expect(calls.find((c) => c.key === 'POST /auth/change-password')?.body).toEqual({
      passwordChangeToken: 'pc-token',
      newPassword: 'a-very-long-new-password',
    });
    expect(calls.find((c) => c.key === 'POST /auth/2fa/verify-setup')?.body).toEqual({
      setupToken: 'setup-token',
      code: '123456',
    });
    expect(sessionStorage.getItem('vf-mis.token')).toBe('access-1');
    expect(sessionStorage.getItem('vf-mis.refresh-token')).toBe('refresh-1');
  });

  it('completes a TOTP challenge and only sets tokens after verification', async () => {
    const { calls } = installFetch({
      'POST /auth/login': () => ({
        body: { twoFactorRequired: true, challengeToken: 'challenge-token' },
      }),
      'POST /auth/2fa/verify': () => ({
        body: {
          user: completedUser,
          accessToken: 'access-2',
          refreshToken: 'refresh-2',
        },
      }),
    });
    const user = userEvent.setup();
    renderApp('/overview');

    await user.type(await screen.findByLabelText(/^email$/i), 'ada@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'correct-password');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(
      await screen.findByRole('heading', { name: /two-factor authentication/i }),
    ).not.toBeNull();
    expect(screen.queryByText('Protected overview')).toBeNull();
    expect(sessionStorage.getItem('vf-mis.token')).toBeNull();
    expect(sessionStorage.getItem('vf-mis.session')).toBeNull();

    await user.type(screen.getByLabelText(/authenticator code/i), '654321');
    await user.click(screen.getByRole('button', { name: /^verify$/i }));

    expect(await screen.findByText('Protected overview')).not.toBeNull();
    expect(calls.find((c) => c.key === 'POST /auth/2fa/verify')?.body).toEqual({
      challengeToken: 'challenge-token',
      code: '654321',
    });
    expect(sessionStorage.getItem('vf-mis.token')).toBe('access-2');
    expect(sessionStorage.getItem('vf-mis.refresh-token')).toBe('refresh-2');
    expect(JSON.parse(sessionStorage.getItem('vf-mis.session') ?? '{}')).toMatchObject({
      email: 'ada@example.com',
      role: 'admin',
    });
  });

  it('completes a backup-code challenge after validating the code format', async () => {
    const { calls } = installFetch({
      'POST /auth/login': () => ({
        body: { twoFactorRequired: true, challengeToken: 'challenge-2' },
      }),
      'POST /auth/2fa/verify-backup': () => ({
        body: {
          user: { ...completedUser, role: 'staff' },
          accessToken: 'access-3',
          refreshToken: 'refresh-3',
        },
      }),
    });
    const user = userEvent.setup();
    renderApp('/login');

    await user.type(await screen.findByLabelText(/^email$/i), 'ada@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'correct-password');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    await screen.findByRole('heading', { name: /two-factor authentication/i });

    await user.click(screen.getByRole('button', { name: /use a backup code instead/i }));
    await screen.findByRole('heading', { name: /use a backup code/i });

    await user.type(screen.getByLabelText(/backup code/i), 'not-a-code');
    await user.click(screen.getByRole('button', { name: /verify backup code/i }));
    expect(await screen.findByText(/invalid backup code/i)).not.toBeNull();
    expect(calls.some((c) => c.key === 'POST /auth/2fa/verify-backup')).toBe(false);

    const backupCode = 'ABCDEF0123456789abcd';
    await user.clear(screen.getByLabelText(/backup code/i));
    await user.type(screen.getByLabelText(/backup code/i), backupCode);
    await user.click(screen.getByRole('button', { name: /verify backup code/i }));

    expect(await screen.findByText('Protected overview')).not.toBeNull();
    expect(calls.find((c) => c.key === 'POST /auth/2fa/verify-backup')?.body).toEqual({
      challengeToken: 'challenge-2',
      backupCode,
    });
    expect(sessionStorage.getItem('vf-mis.token')).toBe('access-3');
  });

  it('shows invalid-code and 429 lockout errors on the TOTP challenge', async () => {
    let attempts = 0;
    installFetch({
      'POST /auth/login': () => ({
        body: { twoFactorRequired: true, challengeToken: 'challenge-3' },
      }),
      'POST /auth/2fa/verify': () => {
        attempts += 1;
        if (attempts === 1) {
          return { status: 429, body: { message: 'Too many attempts, try again later.' } };
        }
        return { status: 401, body: { message: 'Invalid authentication code' } };
      },
    });
    const user = userEvent.setup();
    renderApp('/login');

    await user.type(await screen.findByLabelText(/^email$/i), 'ada@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'correct-password');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    await screen.findByRole('heading', { name: /two-factor authentication/i });

    await user.type(screen.getByLabelText(/authenticator code/i), '111111');
    await user.click(screen.getByRole('button', { name: /^verify$/i }));
    expect(await screen.findByRole('heading', { name: /too many attempts/i })).not.toBeNull();
    expect(screen.getByText(/too many attempts, try again later/i)).not.toBeNull();
    expect(screen.queryByText('Protected overview')).toBeNull();

    await user.clear(screen.getByLabelText(/authenticator code/i));
    await user.type(screen.getByLabelText(/authenticator code/i), '222222');
    await user.click(screen.getByRole('button', { name: /^verify$/i }));
    expect(await screen.findByText(/invalid authentication code/i)).not.toBeNull();
    expect(sessionStorage.getItem('vf-mis.token')).toBeNull();
  });

  it('validates TOTP format without calling the backend or creating a session', async () => {
    const { calls } = installFetch({
      'POST /auth/login': () => ({
        body: { twoFactorRequired: true, challengeToken: 'challenge-4' },
      }),
    });
    const user = userEvent.setup();
    renderApp('/login');

    await user.type(await screen.findByLabelText(/^email$/i), 'ada@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'correct-password');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    await screen.findByRole('heading', { name: /two-factor authentication/i });

    await user.type(screen.getByLabelText(/authenticator code/i), '12');
    await user.click(screen.getByRole('button', { name: /^verify$/i }));
    expect(await screen.findByText(/invalid code/i)).not.toBeNull();

    await waitFor(() => {
      expect(calls.some((c) => c.key === 'POST /auth/2fa/verify')).toBe(false);
    });
    expect(sessionStorage.getItem('vf-mis.token')).toBeNull();
  });
});
