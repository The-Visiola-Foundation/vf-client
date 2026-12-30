import type { Role } from '../lib/access';
import type {
  AuthenticatedPasswordChangeDto,
  BackendUser,
  ChangePasswordDto,
  ChangePasswordResponse,
  CompletedAuthResponse,
  LoginDto,
  LoginResponse,
  PendingAuthResponse,
  RefreshResponse,
  RegisterDto,
  RegisterResponse,
  ResetPasswordDto,
  TwoFactorBackupVerifyDto,
  TwoFactorRequiredResponse,
  TwoFactorSetupDto,
  TwoFactorSetupRequiredResponse,
  TwoFactorSetupResponse,
  TwoFactorVerifyDto,
  TwoFactorVerifySetupDto,
  TwoFactorVerifySetupResponse,
} from './backend';

/** The signed-in user. `role` is the single source of truth for the menu. */
export interface AuthUser {
  email: string;
  name: string;
  role: Role;
}

/** Backend shape of `GET /auth/me`. No role field — mapped to `AuthUser` client-side. */
export type AuthMeDto = BackendUser;

export interface LoginInput extends LoginDto {}

export interface RegisterInput extends RegisterDto {}

export interface RefreshInput {
  refreshToken: string;
}

export interface ResetPasswordInput extends ResetPasswordDto {}

export interface ChangePasswordInput extends ChangePasswordDto {}

export interface AuthenticatedPasswordChangeInput extends AuthenticatedPasswordChangeDto {}

export interface TwoFactorSetupInput extends TwoFactorSetupDto {}

export interface TwoFactorVerifySetupInput extends TwoFactorVerifySetupDto {}

export interface TwoFactorVerifyInput extends TwoFactorVerifyDto {}

export interface TwoFactorBackupVerifyInput extends TwoFactorBackupVerifyDto {}

/** Re-exports so callers can import backend auth contracts from one place. */
export type {
  AuthenticatedPasswordChangeDto,
  ChangePasswordDto,
  ChangePasswordResponse,
  CompletedAuthResponse,
  LoginDto,
  LoginResponse,
  PendingAuthResponse,
  RefreshResponse,
  RegisterDto,
  RegisterResponse,
  ResetPasswordDto,
  TwoFactorBackupVerifyDto,
  TwoFactorRequiredResponse,
  TwoFactorSetupDto,
  TwoFactorSetupRequiredResponse,
  TwoFactorSetupResponse,
  TwoFactorVerifyDto,
  TwoFactorVerifySetupDto,
  TwoFactorVerifySetupResponse,
  BackendUser,
};

/**
 * Map a backend user (+ assumed role) to the UI session user.
 * Backend exposes no role; callers pass the resolved role explicitly.
 */
export function toAuthUser(me: BackendUser, role: Role): AuthUser {
  return { email: me.email, name: me.name, role };
}
