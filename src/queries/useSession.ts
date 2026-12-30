import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AuthUser, LoginInput } from '../types/auth';
import type { Role } from '../lib/access';
import {
  changePassword,
  changeAuthenticatedPassword,
  clearLocalSession,
  isBackendConfigured,
  login,
  logout,
  restoreSession,
  startTwoFactorSetup,
  verifyTwoFactor,
  verifyTwoFactorBackup,
  verifyTwoFactorSetup,
  type AuthResult,
  type TwoFactorSetupCompleted,
  type TwoFactorSetupStart,
} from '../lib/api';
import { queryKeys } from './keys';

/**
 * The session: `AuthUser | null`. `undefined` data with `isLoading` means
 * "still restoring" (refresh / first load); `null` means signed out.
 * Cached forever — it only changes via login/logout mutations.
 */
export function useSession() {
  return useQuery<AuthUser | null>({
    queryKey: queryKeys.session,
    queryFn: restoreSession,
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

/** Only completed auth results update the session cache. */
function useApplyCompletedSession() {
  const qc = useQueryClient();
  return (user: AuthUser) => {
    qc.setQueryData<AuthUser | null>(queryKeys.session, user);
    if (isBackendConfigured) {
      // Dashboard payload is per-user server-side; refetch under the new token.
      qc.invalidateQueries({ queryKey: queryKeys.dashboard });
    }
  };
}

export function useLogin() {
  const applyCompleted = useApplyCompletedSession();
  return useMutation<AuthResult, Error, { input: LoginInput; demoRole?: Role }>({
    mutationFn: (vars) => login(vars.input, vars.demoRole),
    onSuccess: (result) => {
      if (result.status === 'completed') applyCompleted(result.user);
    },
  });
}

export function useChangePassword() {
  const applyCompleted = useApplyCompletedSession();
  return useMutation<
    AuthResult,
    Error,
    { passwordChangeToken: string; newPassword: string }
  >({
    mutationFn: (vars) => changePassword(vars),
    onSuccess: (result) => {
      if (result.status === 'completed') applyCompleted(result.user);
    },
  });
}

/** Self-service password change; success invalidates the current browser session. */
export function useChangeAuthenticatedPassword() {
  const qc = useQueryClient();
  return useMutation<void, Error, { currentPassword: string; newPassword: string }>({
    mutationFn: changeAuthenticatedPassword,
    onSuccess: () => {
      clearLocalSession();
      qc.setQueryData<AuthUser | null>(queryKeys.session, null);
      qc.removeQueries({ queryKey: queryKeys.dashboard });
      qc.setQueryData<string[]>(queryKeys.registerEdits, []);
    },
  });
}

export function useStartTwoFactorSetup() {
  return useMutation<TwoFactorSetupStart, Error, string>({
    mutationFn: (setupToken) => startTwoFactorSetup(setupToken),
  });
}

export function useVerifyTwoFactorSetup() {
  const applyCompleted = useApplyCompletedSession();
  return useMutation<
    TwoFactorSetupCompleted,
    Error,
    { setupToken: string; code: string }
  >({
    mutationFn: (vars) => verifyTwoFactorSetup(vars.setupToken, vars.code),
    onSuccess: (result) => applyCompleted(result.user),
  });
}

export function useVerifyTwoFactor() {
  const applyCompleted = useApplyCompletedSession();
  return useMutation<AuthResult, Error, { challengeToken: string; code: string }>({
    mutationFn: (vars) => verifyTwoFactor(vars.challengeToken, vars.code),
    onSuccess: (result) => {
      if (result.status === 'completed') applyCompleted(result.user);
    },
  });
}

export function useVerifyBackupCode() {
  const applyCompleted = useApplyCompletedSession();
  return useMutation<AuthResult, Error, { challengeToken: string; backupCode: string }>({
    mutationFn: (vars) => verifyTwoFactorBackup(vars.challengeToken, vars.backupCode),
    onSuccess: (result) => {
      if (result.status === 'completed') applyCompleted(result.user);
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: logout,
    onSettled: () => {
      qc.setQueryData<AuthUser | null>(queryKeys.session, null);
      // Never leak one user's dashboard/register state into the next session.
      qc.removeQueries({ queryKey: queryKeys.dashboard });
      qc.setQueryData<string[]>(queryKeys.registerEdits, []);
    },
  });
}
