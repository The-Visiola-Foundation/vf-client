/**
 * ASCG academic resource. Term means, progress split, bands, subjects.
 *
 *   GET /academics?year= -> AscgAcademicResponse
 */
import type { AscgAcademicParams, AscgAcademicResponse } from '../../types/mis';
import { getOrFallback, withParams } from './shared';

export async function fetchAscgAcademic(
  params: AscgAcademicParams = { year: 2025 },
  signal?: AbortSignal,
): Promise<AscgAcademicResponse> {
  return getOrFallback(withParams('/academics', params), { signal });
}

/** ASCG participation resource. Filterable list of student participation records.
 *
 *   GET /ascg-participation?search=&schoolId=&year=&page=&limit= -> AscgParticipationPage
 */
import type { AscgParticipationFilters, AscgParticipationPage } from '../../types/mis';

export async function fetchAscgParticipation(
  filters: AscgParticipationFilters = {},
  signal?: AbortSignal,
): Promise<AscgParticipationPage> {
  const { search, schoolId, year, page = 1, limit = 20 } = filters;
  const requestPage = Number(page) || 1;
  const requestLimit = Number(limit ?? 20) || 20;

  const requestParams = {
    search: (search ?? '').trim() || undefined,
    schoolId: schoolId ?? undefined,
    year: year ?? undefined,
    page: requestPage,
    limit: requestLimit,
  };

  return getOrFallback(withParams('/ascg-participation/filters', requestParams), { signal });
}
