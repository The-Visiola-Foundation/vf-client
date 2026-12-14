import { useEffect, useRef, useState } from 'react';

export const ACCESS_NOTICE_STORAGE_KEY = 'vf-mis-access-notice-accepted';
export const PRIVACY_EMAIL = 'whistleblowing@visiolafoundation.org';

export const SHORT_ACCESS_NOTICE =
  'Authorized users only. This system holds confidential and personal data belonging to the Visiola Foundation. Access without authorization, or with another person’s credentials, is prohibited and may violate data protection and computer misuse laws, including the Nigeria Data Protection Act 2023 and, where applicable, the GDPR. All activity is logged and monitored. By continuing, you confirm that you are the authorized user of these credentials and that you accept these terms.';

export function hasAcceptedAccessNotice() {
  try {
    return sessionStorage.getItem(ACCESS_NOTICE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function clearAcceptedAccessNotice() {
  try {
    sessionStorage.removeItem(ACCESS_NOTICE_STORAGE_KEY);
  } catch {
    // Storage is optional; the acknowledgment remains state-local on the page.
  }
}

export function ShortAccessNotice({
  compact = false,
  marquee = false,
}: {
  compact?: boolean;
  marquee?: boolean;
}) {
  if (marquee) {
    return (
      <aside
        aria-label="Restricted access notice"
        className="access-marquee border-b border-[#D9A6A8] bg-[#FDF2F2] py-1.5 text-[11.5px] text-[#661A1E]"
        tabIndex={0}
      >
        <span className="sr-only">{SHORT_ACCESS_NOTICE}</span>
        <div className="access-marquee-window" aria-hidden="true">
          <div className="access-marquee-track">
            <span className="access-marquee-item">{SHORT_ACCESS_NOTICE}</span>
            <span className="access-marquee-item">{SHORT_ACCESS_NOTICE}</span>
          </div>
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Restricted access notice"
      className={`border-b border-[#D9A6A8] bg-[#FDF2F2] text-[#661A1E] ${
        compact ? 'px-3 py-1.5 text-[11.5px]' : 'px-5 py-2.5 text-[12.5px]'
      }`}
    >
      <p className="mx-auto max-w-360">
        <strong>Authorized users only.</strong> {SHORT_ACCESS_NOTICE}
      </p>
    </aside>
  );
}

export function AccessNoticeDialog({ onAccept }: { onAccept: () => void }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [reachedEnd, setReachedEnd] = useState(false);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    scrollRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;

    const checkEnd = () => {
      const remaining = element.scrollHeight - element.scrollTop - element.clientHeight;
      if (remaining <= 4) setReachedEnd(true);
    };

    checkEnd();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(checkEnd);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  function accept() {
    if (!reachedEnd) return;
    try {
      sessionStorage.setItem(ACCESS_NOTICE_STORAGE_KEY, 'true');
    } catch {
      // The acknowledgment still applies for the current page if storage is unavailable.
    }
    onAccept();
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-ink/75 p-3 sm:p-6"
      role="presentation"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="access-notice-title"
        aria-describedby="access-notice-scroll-status"
        className="flex max-h-[calc(100vh-24px)] w-full max-w-3xl flex-col overflow-hidden rounded-card border border-line bg-card shadow-2xl sm:max-h-[calc(100vh-48px)]"
      >
        <header className="border-b border-line px-5 py-4 sm:px-7">
          <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-vf-red">
            Confidential notice
          </p>
          <h2 id="access-notice-title" className="text-[18px] leading-tight sm:text-[20px]">
            The Visiola Foundation Management Information System:
            <br className="hidden sm:block" /> Notice of Restricted Access and Confidentiality
          </h2>
        </header>

        <div
          ref={scrollRef}
          tabIndex={0}
          onScroll={(event) => {
            const element = event.currentTarget;
            if (element.scrollHeight - element.scrollTop - element.clientHeight <= 4) {
              setReachedEnd(true);
            }
          }}
          className="min-h-0 flex-1 overflow-y-auto px-5 py-5 text-[13.5px] leading-6 text-ink-2 sm:px-7"
          aria-label="Full restricted access notice"
        >
          <p>
            This Management Information System (MIS) belongs to the Visiola Foundation. Access is limited to individuals the Foundation has authorized in writing. Each authorized user receives personal credentials, and those credentials may be used only by the person to whom they were issued.
          </p>

          <NoticeHeading>Authorized use only.</NoticeHeading>
          <p>
            Accessing this system without authorization, or with credentials that were issued to someone else, is prohibited. Sharing, lending, or disclosing your username, password, or any other login credential is also prohibited. Authorized users must use the MIS only for Foundation business and only for the purposes their role requires.
          </p>

          <NoticeHeading>Confidential and personal data.</NoticeHeading>
          <p>
            The MIS holds confidential information about the Foundation&apos;s students, young women, families, schools, donors, partners, and staff. Much of this is personal data, and some relates to children. Unauthorized access to, or any use, copying, sharing, alteration, or deletion of this information, violates the privacy rights of the people concerned and the Foundation&apos;s duty of confidentiality.
          </p>

          <NoticeHeading>Applicable laws.</NoticeHeading>
          <p>
            Unauthorized access and misuse may violate the laws that protect data and computer systems. These may include the Nigeria Data Protection Act 2023, Nigeria&apos;s cybercrime legislation, and, where the data of individuals in the European Union or the United Kingdom is involved, the EU General Data Protection Regulation (GDPR) or the UK GDPR. Violations may lead to civil liability and criminal prosecution.
          </p>

          <NoticeHeading>Monitoring.</NoticeHeading>
          <p>
            The Foundation logs and monitors activity on this system, including logins, searches, views, and changes to records. By accessing the MIS, you consent to this monitoring. The Foundation may use these logs as evidence in disciplinary, civil, or criminal proceedings.
          </p>

          <NoticeHeading>Consequences.</NoticeHeading>
          <p>
            The Foundation will investigate any suspected misuse. It may suspend access immediately, end employment or volunteer relationships, report the incident to law enforcement and data protection authorities, and pursue every legal remedy available.
          </p>

          <NoticeHeading>Reporting.</NoticeHeading>
          <p>
            If you have accessed this system by mistake, or you believe your credentials have been compromised, log out at once and notify the Foundation at{' '}
            <a href={`mailto:${PRIVACY_EMAIL}`} className="font-semibold underline">
              {PRIVACY_EMAIL}
            </a>
            .
          </p>

          <NoticeHeading>Acknowledgment.</NoticeHeading>
          <p>
            By logging in, you confirm that you are the authorized user assigned these credentials, that you have read and understood this notice, and that you agree to comply with it and with the Foundation&apos;s data protection and confidentiality policies.
          </p>
        </div>

        <footer className="flex flex-col gap-3 border-t border-line bg-paper px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <p id="access-notice-scroll-status" aria-live="polite" className="text-[12px] font-medium text-muted">
            {reachedEnd
              ? 'You have reached the end of the notice.'
              : 'Scroll to read the full notice before accepting.'}
          </p>
          <button
            type="button"
            disabled={!reachedEnd}
            onClick={accept}
            className="rounded-[7px] border border-ink bg-ink px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-black disabled:cursor-not-allowed disabled:opacity-45"
          >
            Accept
          </button>
        </footer>
      </section>
    </div>
  );
}

function NoticeHeading({ children }: { children: string }) {
  return <h3 className="mt-5 mb-1 text-[14px] text-ink">{children}</h3>;
}
