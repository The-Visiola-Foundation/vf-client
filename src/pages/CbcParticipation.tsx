import { NavLink, useSearchParams } from 'react-router-dom';
import type { CbcParticipationFilters, School } from '../types/mis';
import { fmt } from '../lib/format';
import { Notice } from '../components/ui/primitives';
import { Eyebrow, Lede, PageTitle } from '../components/ui/layout';
import { Skeleton, TableSkeleton } from '../components/ui/skeleton';
import { CbcFiltersTable } from '../components/register/CbcFiltersTable';
import {
  useCbcParticipationPage,
  useSchools,
} from '../queries/useRegister';

function onDelete(id: string) {
  alert(id)
}

function normalizeSchools(raw: unknown): School[] {
  let value: unknown = raw;

  for (let i = 0; i < 3; i++) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const obj = value as Record<string, unknown>;
      if ('json' in obj) value = obj.json;
      else if ('data' in obj) value = obj.data;
      else break;
    }
  }

  if (Array.isArray(value) && Array.isArray(value[0])) {
    value = value[0];
  }

  return Array.isArray(value)
    ? (value as School[]).filter((s) => s && typeof s.id === 'string')
    : [];
}

export function CbcParticipation(_props: { data?: unknown }) {
  const [params, setParams] = useSearchParams();

  const text = params.get('name') ?? params.get('q') ?? '';
  const country = params.get('country') ?? '';
  const yearRaw = params.get('year') ?? '';
  const year = yearRaw !== '' ? Number(yearRaw) : undefined;
  const track = params.get('track') ?? '';
  const page = Number(params.get('page') ?? '1') || 1;
  const pageSize = Number(params.get('limit') ?? params.get('page_size') ?? '20') || 20;

  const schoolsQuery = useSchools();
  const availableSchools = normalizeSchools(schoolsQuery.data);
  void availableSchools;

  const query = useCbcParticipationPage({
    search: text,
    country,
    year,
    track: track || undefined,
    page,
    limit: pageSize,
  });

  function applyPatch(patch: Partial<CbcParticipationFilters>) {
    const next = new URLSearchParams(params);
    if ('search' in patch) {
      const value = patch.search ?? '';
      if (value) {
        next.set('name', value);
        next.delete('q');
      } else {
        next.delete('name');
        next.delete('q');
      }
      next.delete('page');
    }
    if ('country' in patch) {
      const value = patch.country ?? '';
      if (value) {
        next.set('country', value);
      } else {
        next.delete('country');
      }
      next.delete('page');
    }
    if ('year' in patch) {
      const value = patch.year ?? undefined;
      if (value !== undefined) {
        next.set('year', String(value));
      } else {
        next.delete('year');
      }
      next.delete('page');
    }
    if ('track' in patch) {
      const value = patch.track ?? '';
      if (value) {
        next.set('track', value);
      } else {
        next.delete('track');
      }
      next.delete('page');
    }
    next.delete('page_size');
    next.delete('limit');
    setParams(next, { replace: true });
  }

  function onPageChange(nextPage: number) {
    if (!query.data) return;
    const next = new URLSearchParams(params);
    const limit = Number(params.get('limit') ?? params.get('page_size') ?? 20) || 20;
    const totalPages = query.data.totalPages ?? 1;
    const bounded = Math.min(Math.max(1, nextPage), totalPages);
    next.set('page', String(bounded));
    next.set('limit', String(limit));
    next.delete('page_size');
    setParams(next, { replace: true });
  }

  const isInitialLoad = query.isLoading && !query.data;
  const rows = query.data?.data ?? [];
  const total = query.data?.totalCount ?? 0;
  const currentPage = query.data?.page ?? page;
  const totalPages = query.data?.totalPages ?? 1;

  return (
    <>
      <Eyebrow>Records · key staff only</Eyebrow>
      <PageTitle>CBC participation</PageTitle>
      <Lede>
        Search, review and manage CBC participation records by student name, country, year and track.
      </Lede>

      <div className="mb-3.25 flex flex-wrap items-center gap-2.5 justify-between">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const search = (form.elements.namedItem('search') as HTMLInputElement).value;
            const countryVal = (form.elements.namedItem('country') as HTMLInputElement).value;
            const yearVal = (form.elements.namedItem('year') as HTMLSelectElement).value;
            const trackVal = (form.elements.namedItem('track') as HTMLSelectElement).value;
            applyPatch({
              search,
              country: countryVal,
              year: yearVal !== '' ? Number(yearVal) : undefined,
              track: trackVal || undefined,
            });
          }}
          className="flex flex-wrap items-center gap-2.5"
        >
          <input
            name="search"
            type="search"
            defaultValue={text}
            placeholder="Search by student name"
            style={{ minWidth: 260 }}
            className="rounded-[7px] border border-line-2 bg-card px-2.5 py-[7px] text-[13px] text-ink"
          />
          <input
            name="country"
            type="text"
            defaultValue={country}
            placeholder="Filter by country"
            className="rounded-[7px] border border-line-2 bg-card px-2.5 py-[7px] text-[13px] text-ink"
          />
          <select
            name="year"
            defaultValue={yearRaw}
            className="rounded-[7px] border border-line-2 bg-card px-2.5 py-[7px] text-[13px] text-ink"
          >
            <option value="">All years</option>
            {[2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026].map((y) => (
              <option key={y} value={String(y)}>{y}</option>
            ))}
          </select>
          <select
            name="track"
            defaultValue={track}
            className="rounded-[7px] border border-line-2 bg-card px-2.5 py-[7px] text-[13px] text-ink"
          >
            <option value="">All tracks</option>
            {['full-stack', 'data', 'ui-ux', 'other'].map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <button
            type="submit"
            className="rounded-[7px] border border-ink bg-ink px-3.25 py-1.75 text-[13px] font-semibold text-white hover:bg-black disabled:cursor-not-allowed disabled:opacity-60"
            disabled={query.isFetching}
          >
            Search
          </button>

        </form>

        <NavLink
          to="/cbc"
          className="rounded-[7px] border border-line-2 bg-card px-3.25 py-1.75 text-[13px] font-semibold text-ink hover:bg-line-2"
        >
          Go back to CBC page
        </NavLink>
      </div>

      {query.isFetching && !isInitialLoad ? (
        <div
          role="progressbar"
          aria-label="Refreshing CBC participation"
          className="mb-3 h-0.5 w-full overflow-hidden rounded-full bg-line"
        >
          <div className="h-full w-1/4 animate-[fetch-bar_1.1s_ease-in-out_infinite] bg-vf-blue" />
        </div>
      ) : null}

      {query.isError && !query.data ? (
        <Notice variant="err" title="CBC participation unavailable">
          <p>
            {query.error instanceof Error && query.error.message
              ? query.error.message
              : 'The CBC participation records could not be loaded.'}
          </p>
          <button
            type="button"
            onClick={() => query.refetch()}
            className="mt-3 rounded-[7px] border border-ink bg-ink px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-black"
          >
            Try again
          </button>
        </Notice>
      ) : isInitialLoad ? (
        <div role="status" aria-live="polite" aria-busy="true">
          <span className="sr-only">Loading CBC participation…</span>
          <Skeleton className="mb-3 h-3.5 w-44" />
          <TableSkeleton rows={8} cols={6} />
          <div className="mt-4 flex items-center justify-between gap-3">
            <Skeleton className="h-9 w-20" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-9 w-14" />
          </div>
        </div>
      ) : (
        <>
          <p className="mb-3 -mt-1 text-[12.5px] text-muted">
            Showing <b className="font-mono tabular-nums">{fmt(rows.length)}</b> of{' '}
            <b className="font-mono tabular-nums">{fmt(total)}</b> students
          </p>

          <CbcFiltersTable rows={rows} onDelete={onDelete} />

          <div className="mt-4 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onPageChange(currentPage - 1)}
              disabled={currentPage <= 1 || query.isFetching}
              className="rounded-[7px] border border-line-2 bg-card px-3 py-2 text-[12.5px] font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-[12.5px] text-muted">
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => onPageChange(currentPage + 1)}
              disabled={currentPage >= totalPages || query.isFetching}
              className="rounded-[7px] border border-line-2 bg-card px-3 py-2 text-[12.5px] font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </>
      )}
    </>
  );
}