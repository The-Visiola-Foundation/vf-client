import { useState } from 'react';
import type { AuthUser } from '../../types/auth';
import { ROLES } from '../../lib/access';
import { logoUrl } from '../../lib/api';
import { ShortAccessNotice } from '../AccessNotice';
import { ChangePasswordDialog } from '../security/ChangePasswordDialog';

export function TopBar({
  user,
  signingOut,
  onSignOut,
  onPasswordChanged,
}: {
  user: AuthUser;
  signingOut: boolean;
  onSignOut: () => void;
  onPasswordChanged: () => void;
}) {
  const [isPasswordDialogOpen, setPasswordDialogOpen] = useState(false);
  const roleName = ROLES.find((r) => r.id === user.role)?.label ?? user.role;

  return (
    <div className="sticky top-0 z-40">
      <ShortAccessNotice compact marquee={false} />
      <header className="flex flex-wrap items-center gap-4 border-b border-line bg-card px-5 py-3 max-[820px]:px-3.5">
        <img src={logoUrl} alt="The Visiola Foundation" className="block h-[38px] w-auto" />
        <div className="flex-1" />
        <span
          className="rounded-full border border-line-2 bg-paper px-3 py-1 text-[12.5px] font-semibold text-ink-2"
          title={user.email}
        >
          {user.name} · {roleName}
        </span>
        <button
          type="button"
          onClick={() => setPasswordDialogOpen(true)}
          disabled={signingOut}
          className="rounded-[7px] border border-line-2 bg-card px-[13px] py-[7px] text-[13px] font-semibold text-ink-2 hover:border-ink disabled:cursor-wait disabled:opacity-70"
        >
          Change password
        </button>
        <button
          type="button"
          onClick={onSignOut}
          disabled={signingOut}
          className="rounded-[7px] border border-line-2 bg-card px-[13px] py-[7px] text-[13px] font-semibold text-ink hover:border-ink disabled:cursor-wait disabled:opacity-70"
        >
          {signingOut ? 'Signing out…' : 'Sign out'}
        </button>
      </header>
      {isPasswordDialogOpen ? (
        <ChangePasswordDialog
          onClose={() => setPasswordDialogOpen(false)}
          onSuccess={onPasswordChanged}
        />
      ) : null}
    </div>
  );
}
