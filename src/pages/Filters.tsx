import { useState } from 'react';
import { NavLink, useSearchParams } from 'react-router-dom';
import type { AscgParticipationFilters, School } from '../types/mis';
import { Notice } from '../components/ui/primitives';
import { Eyebrow, Lede, PageTitle } from '../components/ui/layout';
import { Skeleton, TableSkeleton } from '../components/ui/skeleton';
import { FiltersTable } from '../components/register/FiltersTable';
import { DeleteEnrolmentModal } from '../components/register/DeleteEnrolmentModal';
import { FilterSummary } from '../components/register/FilterSummary';
import {
  useAscgParticipationPage,
  useDeleteStudentSection,
  useSchools,
} from '../queries/useRegister';
import { ASCG_YEARS } from '../components/layout/AppLayout';

/**
 * The /schools endpoint responds with { json: [School[], count] }. The API
 * request layer does not unwrap this envelope, so normalise it here the same
 * way Student.tsx does before rendering the dropdown options.
 */
function normalizeSchools(raw: unknown): School[] {
  let value: unknown = raw;

  // Unwrap envelopes like { json: ... } or { data: ... }
  for (let i = 0; i < 3; i++) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const obj = value as Record<string, unknown>;
      if ('json' in obj) value = obj.json;
      else if ('data' in obj) value = obj.data;
      else break;
    }
  }

  // Unwrap the [items, count] tuple
  if (Array.isArray(value) && Array.isArray(value[0])) {
    value = value[0];
  }

  return Array.isArray(value)
    ? (value as School[]).filter((s) => s && typeof s.id === 'string')
    : [];
}

export function Filters(_props: { data?: unknown }) {
  const [params, setParams] = useSearchParams();

  const text = params.get('name') ?? params.get('q') ?? '';
  const schoolId = params.get('schoolId') ?? '';
  const yearRaw = params.get('year') ?? '';
  const year = yearRaw !== '' ? Number(yearRaw) : undefined;
  const page = Number(params.get('page') ?? '1') || 1;
  const pageSize = Number(params.get('limit') ?? params.get('page_size') ?? '20') || 20;

  const schoolsQuery = useSchools();
  const availableSchools = normalizeSchools(schoolsQuery.data);

  const query = useAscgParticipationPage({
    search: text,
    schoolId,
    year,
    page,
    limit: pageSize,
  });

  function applyPatch(patch: Partial<AscgParticipationFilters>) {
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
    if ('schoolId' in patch) {
      const value = patch.schoolId ?? '';
      if (value) {
        next.set('schoolId', value);
      } else {
        next.delete('schoolId');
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
    next.delete('page_size');
    next.delete('limit');
    setParams(next, { replace: true });
  }

  function clearFilters() {
    setParams(new URLSearchParams(), { replace: true });
  }

  function removeFilter(key: string) {
    if (key === 'search') applyPatch({ search: '' });
    if (key === 'schoolId') applyPatch({ schoolId: '' });
    if (key === 'year') applyPatch({ year: undefined });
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

  const activeSchool = availableSchools.find((school) => school.id === schoolId);
  const filterChips = [
    ...(text ? [{ key: 'search', label: `Student: ${text}` }] : []),
    ...(schoolId ? [{ key: 'schoolId', label: `School: ${activeSchool?.school ?? schoolId}` }] : []),
    ...(yearRaw ? [{ key: 'year', label: `Year: ${yearRaw}` }] : []),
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
        type: 'ascg-participation',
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
      <PageTitle>ASCG participation</PageTitle>
      <Lede>
        Search, review and manage ASCG participation records by student name, school and year.
      </Lede>

      <div className="mb-3.25 flex flex-wrap items-center gap-2.5 justify-between">
        <form
          key={`${text}|${schoolId}|${yearRaw}`}
                    onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const search = (form.elements.namedItem('search') as HTMLInputElement).value;
            const schoolIdVal = (form.elements.namedItem('schoolId') as HTMLSelectElement).value;
            const yearVal = (form.elements.namedItem('year') as HTMLSelectElement).value;
            applyPatch({ search, schoolId: schoolIdVal, year: yearVal !== '' ? Number(yearVal) : undefined });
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
            name="schoolId"
            defaultValue={schoolId}
            className="rounded-[7px] border border-line-2 bg-card px-2.5 py-1.75 text-[13px] text-ink"
          >
            <option value="">All schools</option>
            {availableSchools.map((s) => (
              <option key={s.id} value={s.id}>{s.school}</option>
            ))}
          </select>
          <select
            name="year"
            defaultValue={yearRaw}
            className="rounded-[7px] border border-line-2 bg-card px-2.5 py-1.75 text-[13px] text-ink"
          >
            <option value="">All years</option>
            {ASCG_YEARS.map((y) => (
              <option key={y} value={String(y)}>{y}</option>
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
          to="/ascg"
          className="rounded-[7px] border border-line-2 bg-card px-3.25 py-1.75 text-[13px] font-semibold text-ink hover:bg-line-2"
        >
          Go back to ASCG page
        </NavLink>
      </div>


      {query.isFetching && !isInitialLoad ? (
        <div
          role="progressbar"
          aria-label="Refreshing ASCG participation"
          className="mb-3 h-0.5 w-full overflow-hidden rounded-full bg-line"
        >
          <div className="h-full w-1/4 animate-[fetch-bar_1.1s_ease-in-out_infinite] bg-vf-blue" />
        </div>
      ) : null}

      {query.isError && !query.data ? (
        <Notice variant="err" title="ASCG participation unavailable">
          <p>
            {query.error instanceof Error && query.error.message
              ? query.error.message
              : 'The ASCG participation records could not be loaded.'}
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
          <span className="sr-only">Loading ASCG participation…</span>
          <Skeleton className="mb-3 h-3.5 w-44" />
          <TableSkeleton rows={8} cols={4} />
          <div className="mt-4 flex items-center justify-between gap-3">
            <Skeleton className="h-9 w-20" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-9 w-14" />
          </div>
        </div>
      ) : (
        <>
          <FilterSummary
            noun="ASCG enrolments"
            chips={filterChips}
            visibleCount={rows.length}
            totalCount={total}
            busy={query.isFetching}
            onRemove={removeFilter}
            onClear={clearFilters}
          />

          <FiltersTable rows={rows} onDelete={requestDelete} />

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
          title={`Delete ASCG enrolment?`}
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