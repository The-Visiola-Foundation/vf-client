import { useState } from 'react';
import { NavLink, useSearchParams } from 'react-router-dom';
import type { CbcParticipationFilters, School, Track } from '../types/mis';
import { Notice } from '../components/ui/primitives';
import { Eyebrow, Lede, PageTitle } from '../components/ui/layout';
import { Skeleton, TableSkeleton } from '../components/ui/skeleton';
import { CbcFiltersTable } from '../components/register/CbcFiltersTable';
import { DeleteEnrolmentModal } from '../components/register/DeleteEnrolmentModal';
import { FilterSummary } from '../components/register/FilterSummary';
import {
  useCbcParticipationPage,
  useDeleteStudentSection,
  useSchools,
  useTracks,
} from '../queries/useRegister';
import { CBC_YEARS } from '../components/layout/AppLayout';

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

function normalizeTracks(raw: unknown): Track[] {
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
    ? (value as Track[]).filter((t) => t && typeof t.track === 'string')
    : [];
}

export function CbcParticipation(_props: { data?: unknown }) {
  const [params, setParams] = useSearchParams();

  const text = params.get('name') ?? params.get('q') ?? '';
  const country = params.get('country') ?? '';
  const yearRaw = params.get('year') ?? '';
  const year = yearRaw !== '' ? Number(yearRaw) : undefined;
  const trackId = params.get('trackId') ?? '';
  const page = Number(params.get('page') ?? '1') || 1;
  const pageSize = Number(params.get('limit') ?? params.get('page_size') ?? '20') || 20;

  const schoolsQuery = useSchools();
  const tracksQuery = useTracks();
  const availableSchools = normalizeSchools(schoolsQuery.data);
  void availableSchools;

  const query = useCbcParticipationPage({
    search: text,
    country,
    year,
    trackId: trackId || undefined,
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
    if ('trackId' in patch) {
      const value = patch.trackId ?? '';
      if (value) {
        next.set('trackId', value);
      } else {
        next.delete('trackId');
      }
      next.delete('page');
    }
    next.delete('page_size');
    next.delete('limit');
    setParams(next, { replace: true });
  }

  function clearFilters() {
    setParams(new URLSearchParams(), { replace: true });
  }

  function removeFilter(key: string) {
    if (key === 'search') applyPatch({ search: '' });
    if (key === 'country') applyPatch({ country: '' });
    if (key === 'year') applyPatch({ year: undefined });
    if (key === 'trackId') applyPatch({ trackId: undefined });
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

  const availableTracks = normalizeTracks(tracksQuery.data);
  const activeTrack = availableTracks.find((track) => String(track.id) === trackId);
  const filterChips = [
    ...(text ? [{ key: 'search', label: `Student: ${text}` }] : []),
    ...(country ? [{ key: 'country', label: `Country: ${country}` }] : []),
    ...(yearRaw ? [{ key: 'year', label: `Year: ${yearRaw}` }] : []),
    ...(trackId ? [{ key: 'trackId', label: `Track: ${activeTrack?.track ?? trackId}` }] : []),
  ];

  const deleteSection = useDeleteStudentSection();
  const [deleteTarget, setDeleteTarget] = useState<{ recordId: string; studentId: string } | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  function requestDelete(recordId: string, studentId: string) {
    setDeleteError(null);
    setDeleteTarget({ recordId, studentId });
  }

  function closeDelete() {
    if (deleteSection.isPending) return;
    setDeleteTarget(null);
    setDeleteError(null);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleteError(null);

    try {
      await deleteSection.mutateAsync({
        studentId: deleteTarget.studentId,
        type: 'cbc-participation',
        recordId: deleteTarget.recordId,
      });
      setDeleteTarget(null);
      await query.refetch();
    } catch (err) {
      setDeleteError(err instanceof Error && err.message ? err.message : 'The enrolment could not be deleted.');
    }
  }

  return (
    <>
      <Eyebrow>Records · key staff only</Eyebrow>
      <PageTitle>CBC enrolments</PageTitle>
      <Lede>
        Search, review and manage CBC enrolment records by student name, year and track.
      </Lede>

      <div className="mb-3.25 flex flex-wrap items-center gap-2.5 justify-between">
        <form
          key={`${text}|${country}|${yearRaw}|${trackId}`}
                    onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const search = (form.elements.namedItem('search') as HTMLInputElement).value;
            const yearVal = (form.elements.namedItem('year') as HTMLSelectElement).value;
            const trackVal = (form.elements.namedItem('track') as HTMLSelectElement).value;
            applyPatch({
              search,
              year: yearVal !== '' ? Number(yearVal) : undefined,
              trackId: trackVal || undefined,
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
            className="rounded-[7px] border border-line-2 bg-card px-2.5 py-1.75 text-[13px] text-ink"
          />
          <select
            name="year"
            defaultValue={yearRaw}
            className="rounded-[7px] border border-line-2 bg-card px-2.5 py-1.75 text-[13px] text-ink"
          >
            <option value="">All years</option>
            {CBC_YEARS.map((y) => (
              <option key={y} value={String(y)}>{y}</option>
            ))}
          </select>
          <select
            name="track"
            defaultValue={trackId}
            className="rounded-[7px] border border-line-2 bg-card px-2.5 py-1.75 text-[13px] text-ink"
          >
            <option value="">All tracks</option>
            {tracksQuery.data ? normalizeTracks(tracksQuery.data).map((t) => (
              <option key={t.id} value={t.id}>{t.track}</option>
            )) : (
              <option value="">No tracks available</option>
            )}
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
          <FilterSummary
            noun="CBC enrolments"
            chips={filterChips}
            visibleCount={rows.length}
            totalCount={total}
            busy={query.isFetching}
            onRemove={removeFilter}
            onClear={clearFilters}
          />

          <CbcFiltersTable rows={rows} onDelete={requestDelete} />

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
      {deleteTarget && (
        <DeleteEnrolmentModal
          title={`Delete CBC enrolment?`}
          description="This will permanently delete this enrolment record."
          pending={deleteSection.isPending}
          error={deleteError}
          onCancel={closeDelete}
          onConfirm={confirmDelete}
        />
      )}

    </>
  );
}