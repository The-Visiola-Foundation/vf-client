import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ChangePasswordDialog } from './ChangePasswordDialog';
import { clearAuthTokens, setAuthTokens } from '../../lib/api/client';

vi.mock('../../lib/api/config', () => ({
  API_BASE_URL: 'https://api.example.test',
  isBackendConfigured: true,
  SKIP_AUTH: false,
  isAuthRequired: true,
}));

afterEach(() => {
  cleanup();
  clearAuthTokens();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

function renderDialog(onSuccess = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return {
    onSuccess,
    ...render(
      <QueryClientProvider client={queryClient}>
        <ChangePasswordDialog onClose={vi.fn()} onSuccess={onSuccess} />
      </QueryClientProvider>,
    ),
  };
}

describe('ChangePasswordDialog', () => {
  it('sends an authenticated password change and clears the local session on success', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    setAuthTokens('access-token', 'refresh-token');
    sessionStorage.setItem('vf-mis.session', JSON.stringify({ email: 'user@example.test' }));
    const onSuccess = vi.fn();
    const user = userEvent.setup();

    renderDialog(onSuccess);
    await user.type(screen.getByLabelText('Current password'), 'current-password');
    await user.type(screen.getByLabelText('New password'), 'new-password-123');
    await user.type(screen.getByLabelText('Confirm new password'), 'new-password-123');
    await user.click(screen.getByRole('button', { name: 'Update password' }));

    expect(await screen.findByRole('dialog')).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.test/auth/password',
      expect.objectContaining({
        method: 'PATCH',
        headers: expect.objectContaining({ Authorization: 'Bearer access-token' }),
        body: JSON.stringify({
          currentPassword: 'current-password',
          newPassword: 'new-password-123',
        }),
      }),
    );
    expect(onSuccess).toHaveBeenCalledOnce();
    expect(sessionStorage.getItem('vf-mis.token')).toBeNull();
    expect(sessionStorage.getItem('vf-mis.refresh-token')).toBeNull();
    expect(sessionStorage.getItem('vf-mis.session')).toBeNull();
  });

  it('blocks submission when the new password confirmation does not match', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();

    renderDialog();
    await user.type(screen.getByLabelText('Current password'), 'current-password');
    await user.type(screen.getByLabelText('New password'), 'new-password-123');
    await user.type(screen.getByLabelText('Confirm new password'), 'different-password');
    await user.click(screen.getByRole('button', { name: 'Update password' }));

    expect(screen.getByRole('alert').textContent).toContain('do not match');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
