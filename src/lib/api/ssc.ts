/**
 * STEM Camps resource. Supplies the camp list, per-camp impact, year rollup,
 * and core-measure comparison.
 *
 *   GET /ssc/camps              -> SscCamp[]
 *   GET /ssc/camps/:campId/impact -> SscImpactPayload | null
 *   GET /ssc/years/:year/rollup   -> SscYearRollup | null
 *   GET /ssc/compare?core=<code>  -> SscCompareRow[]
 *
 * In UI-only mode (no `VITE_API_BASE_URL`) every function returns an empty
 * shape so the empty-state view renders with zero backend. With a backend
 * configured the same functions hit the real paths. Components and hooks never
 * branch on the mode — they just call these functions.
 */
import type {
  ScParticipationFilters,
  ScParticipationPage,
} from '../../types/mis';
import { SCResponse } from '../../types/mis';
import type {
  SscCompareResponse,
  SscImpactPayload,
  SscYearRollup,
} from '../../types/ssc';
import { apiRequest } from './client';
import { getOrFallback, withParams } from './shared';
// import { isBackendConfigured } from './config';

/** All camps, with a `hasResults` flag the UI uses to pick its view. */
export async function fetchSscCamps(
  params: {} = {},
  signal?: AbortSignal): Promise<SCResponse> {
  return apiRequest<SCResponse>(withParams('/sc-participation', params),
    { signal }
  );
}

export async function fetchScParticipation(
  filters: ScParticipationFilters = {},
  signal?: AbortSignal,
): Promise<ScParticipationPage> {
  const { search, year, type, page = 1, limit = 20 } = filters;
  const requestPage = Number(page) || 1;
  const requestLimit = Number(limit ?? 20) || 20;

  const requestParams = {
    search: (search ?? '').trim() || undefined,
    year: year ?? undefined,
    type: type ?? undefined,
    page: requestPage,
    limit: requestLimit,
  };

  return apiRequest<ScParticipationPage>(withParams('/sc-participation/filters', requestParams), { signal });
}

/** One camp's full impact payload, or `null` when no results exist. */
export async function fetchSscImpact(
  campId: string,
  signal?: AbortSignal,
): Promise<SscImpactPayload | null> {
  return getOrFallback<SscImpactPayload | null>(
    `/ssc/camps/${encodeURIComponent(campId)}/impact`,
    { signal }
  );
}

/** Year-level rollup across camps, or `null` when nothing is loaded. */
export async function fetchSscYearRollup(
  year: number,
  signal?: AbortSignal,
): Promise<SscYearRollup | null> {
  return getOrFallback<SscYearRollup | null>(
    withParams(`/ssc/years/${year}/rollup`, {}),
    { signal }
  );
}

/** Core-measure comparison rows for a given core code. */
export async function fetchSscCompare(
  core: string,
  signal?: AbortSignal,
): Promise<SscCompareResponse> {
  return getOrFallback<SscCompareResponse>(
    withParams('/ssc/compare', { core }),
    { signal }
  );
}