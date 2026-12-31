/**
 * Central query-key factory. Keeping every key here means cache reads/writes
 * and invalidations can never drift apart as more resources are added.
 */
export const queryKeys = {
  /** The signed-in user (`AuthUser | null`). Source of truth for role/menu. */
  session: ['session'] as const,
  /** The whole dashboard snapshot / backing payload (v0 monolith). */
  dashboard: ['mis-data'] as const,
  /** Overview KPIs + completeness gauges. */
  overview: ['mis', 'overview'] as const,
  /** Reach series, optionally filtered by year range / programme. */
  reach: (params?: Record<string, string | number | undefined>) =>
    ['mis', 'reach', params ?? {}] as const,
  /** ASCG academic aggregates for a cohort. */
  ascg: (params?: { year?: number }) => ['ascg', params ?? {}] as const,
  /** CBC summary (empty until graduate records exist). */
  cbcSummary: (params?: { year?: number }) => ['cbc', params ?? {}] as const,
  /** CBC graduates list. */
  cbcGraduates: ['mis', 'cbc', 'stats'] as const,
  /** CBC outcomes list. */
  cbcOutcomes: (params?: { months_after?: number }) =>
    ['mis', 'cbc', 'outcomes', params ?? {}] as const,
  /** School names for register filters. */
  schools: ['mis', 'schools'] as const,
  /** One paginated register page for a filter set. */
  registerPage: (filters?: Record<string, string | number | boolean | undefined>) =>
    ['mis', 'students', filters ?? {}] as const,
  /** One paginated ASCG participation page for a filter set. */
  ascgParticipation: (filters?: Record<string, string | number | boolean | undefined>) =>
    ['mis', 'ascg-participation', filters ?? {}] as const,
  /** One paginated CBC participation page for a filter set. */
  cbcParticipation: (filters?: Record<string, string | number | boolean | undefined>) =>
    ['mis', 'cbc-participation', filters ?? {}] as const,
  /** One paginated SC participation page for a filter set. */
  scParticipation: (filters?: Record<string, string | number | boolean | undefined>) =>
    ['mis', 'sc-participation', filters ?? {}] as const,
  /** One student record by UID. */
  student: (id: string) => ['mis', 'student', id] as const,
  /** Subject catalog for student grade entry. */
  subjects: ['mis', 'subjects'] as const,
  /** The set of `uid|field` pairs edited this session. */
  registerEdits: ['register-edits'] as const,
  /** Data-quality summary aggregates. */
  qualitySummary: ['mis', 'quality', 'summary'] as const,
  /** One paginated quality-issue page for a filter set. */
  qualityIssues: (params?: Record<string, string | number | undefined>) =>
    ['mis', 'quality', 'issues', params ?? {}] as const,
  /** Board aggregate summary (never individual records). */
  boardSummary: ['mis', 'board-summary'] as const,
  /** Programme spend rows (empty until finance data exists). */
  programmeSpend: (params?: Record<string, string | number | undefined>) =>
    ['mis', 'finance', 'spend', params ?? {}] as const,
  /** Metrics-to-add proposals (static today). */
  metricProposals: ['mis', 'metrics-proposals'] as const,
  /** All SSC camps with a `hasResults` flag. */
  sscCamps: (params?: Record<string, string | number | undefined>) => ['sc', 'camps', 'year', params?.year ?? 0] as const,
  /** One camp's full impact payload (`null` when no results). */
  sscImpact: (campId: string) => ['ssc', 'camps', campId, 'impact'] as const,
  /** Year-level rollup across camps (`null` when nothing loaded). */
  sscYearRollup: (year: number) => ['ssc', 'years', year, 'rollup'] as const,
  /** Core-measure comparison rows for a given core code. */
  sscCompare: (core: string) => ['ssc', 'compare', core] as const,
};

