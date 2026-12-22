import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Login } from './Login';
import { RequireAuth } from './RequireAuth';
import { clearAuthTokens } from '../lib/api/client';
import { ACCESS_NOTICE_STORAGE_KEY } from '../components/AccessNotice';

vi.mock('../lib/api/config', () => ({
  API_BASE_URL: '',
  isBackendConfigured: false,
  SKIP_AUTH: false,
  isAuthRequired: false,
}));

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

describe('Login demo mode', () => {
  it('signs in with a demo persona without calling any MFA endpoints', async () => {
    const fetchMock = vi.fn(() => {
      throw new Error('Demo mode must not call the backend');
    });
    vi.stubGlobal('fetch', fetchMock);

    const qc = new QueryClient({
      defaultOptions: {
        queries: { retry: false, staleTime: Infinity, gcTime: Infinity },
        mutations: { retry: false },
      },
    });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/login']}>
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
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /key staff/i }));
    await user.type(screen.getByLabelText(/^password$/i), 'any-password');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(
      await screen.findByText('Protected overview', {}, { timeout: 3000 }),
    ).not.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByText(/two-factor/i)).toBeNull();
    expect(sessionStorage.getItem('vf-mis.token')).toBe('demo-token');
  });
});
