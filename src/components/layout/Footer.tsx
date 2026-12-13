import { ShortAccessNotice } from '../AccessNotice';

export function Footer({
  roleLabel,
}: {
  generated: string;
  roleLabel: string;
}) {
  return (
    <footer className="mt-11 border-t border-line">
      <div className="pt-4 text-[12px] text-muted">
        The Visiola Foundation · Management Information System ·
        Signed in as <b>{roleLabel}</b>.
      </div>
      <ShortAccessNotice />
    </footer>
  );
}
