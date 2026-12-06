import { useMemo } from 'react';
import { Loader } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { Card, Kpi, Notice } from '../components/ui/primitives';
import {
  Eyebrow,
  Grid4,
  Lede,
  PageTitle,
  SectionHeading,
} from '../components/ui/layout';
import { BarChart } from '../components/ui/charts';
import { Table, TableWrap, Td, TdNum, Th, Tr } from '../components/ui/table';
import type { CbcResponse } from '../types/mis';
import { useCbcGraduates } from '../queries/usePages';
import { fmt } from '../lib/format';

const yearLabel = (year: number) => (year === 0 ? 'all years' : String(year));

/* -------------------------------------------------------------------------- */
/* Types                                                                      */

/** Internal row shape for track data after sorting and mapping. */
/* -------------------------------------------------------------------------- */
/* Derived data hook                                                          */

/**
 * Extract and normalize CBC metrics from raw data, using useMemo for
 * consistent rendering across re-renders.
 */
function useCbcMetrics(data: CbcResponse, year: number) {
  const { isLoading, isError, data: outcomeData } = useCbcGraduates();

  const tracks = Array.isArray(data?.tracks) ? data.tracks : [];
  const total = Number.isFinite(data?.total) ? Number(data.total) : 0;
  const uniqueCount = Number.isFinite(data?.uniqueCount) ? Number(data.uniqueCount) : 0;
  const cohortsBreakdown = Array.isArray(data?.cohortsBreakdown) ? data.cohortsBreakdown : [];

  const orderedTracks = [...tracks]
    .filter((track) => track && Number.isFinite(Number(track.studentCount)))
    .map((track) => ({
      ...track,
      studentCount: Number(track.studentCount) || 0,
    }))
    .sort((a, b) => b.studentCount - a.studentCount);

  const orderedCohorts = [...cohortsBreakdown]
    .filter((cohort) => cohort && Number.isFinite(Number(cohort.studentCount)))
    .map((cohort) => ({
      ...cohort,
      studentCount: Number(cohort.studentCount) || 0,
    }))
    .sort((a, b) => {
      const rankDiff =
        (String(a.cohort ?? '').trim().toLowerCase().includes('one') ? 0 :
          String(b.cohort ?? '').trim().toLowerCase().includes('one') ? -1 :
          String(a.cohort ?? '').trim().toLowerCase().includes('weekend') ? 2 :
          String(b.cohort ?? '').trim().toLowerCase().includes('weekend') ? -2 : 0);
      if (rankDiff !== 0) return rankDiff;
      return b.studentCount - a.studentCount;
    });

  const cohortRows = orderedCohorts.map((cohort) => ({
    label: formatCohortLabel(cohort.cohort),
    value: cohort.studentCount,
  }));

  const showCohortSection = year !== 0;

  return useMemo(() => ({
    orderedTracks,
    total,
    uniqueCount,
    orderedCohorts,
    cohortRows,
    showCohortSection,
    outcomeData,
    isLoading,
    isError,
  }), [
    orderedTracks,
    total,
    uniqueCount,
    orderedCohorts,
    cohortRows,
    showCohortSection,
    outcomeData,
    isLoading,
    isError,
  ]);
}

type CbcMetrics = ReturnType<typeof useCbcMetrics>;

/* -------------------------------------------------------------------------- */
/* Components                                                                 */

/** Enrolment overview section with KPIs. */
function EnrolmentOverview({
  metrics,
}: { metrics: CbcMetrics }) {
  const { total, uniqueCount, orderedTracks } = metrics;

  return (
    <>
      <SectionHeading>Enrolment overview</SectionHeading>

      <Grid4>
        <Kpi
          label="Total enrolments"
          value={fmt(total)}
          sub="A girl in two tracks is counted twice"
          accent="purple"
        />
        <Kpi
          label="Unique students"
          value={fmt(uniqueCount)}
          sub="Each girl counted once, across all tracks"
          accent="purple"
        />
        <Kpi
          label="Learning tracks"
          value={fmt(orderedTracks.length)}
          sub={`Tracks with enrolments in ${yearLabel(0)}`}
          accent="purple"
        />
      </Grid4>

      <div className="mt-3 mb-3.25 flex items-center gap-2.5">
        <NavLink
          to="/cbc-participation"
          className="rounded-[7px] border border-line-2 bg-card px-3 py-1.5 text-[13px] font-semibold text-ink hover:bg-line-2"
        >
          View CBC enrolment records
        </NavLink>
      </div>

      <SectionHeading>Enrolments by track</SectionHeading>

      {orderedTracks.length === 0 ? (
        <Card>
          <p className="mb-0 text-sm text-muted">
            No enrolments recorded for {yearLabel(0)}.
          </p>
        </Card>
      ) : (
        <TableWrap>
          <Table>
            <thead>
              <tr>
                <Th>Track</Th>
                <Th align="right">Enrolments</Th>
                <Th align="right">Share of enrolments</Th>
              </tr>
            </thead>
            <tbody>
              {orderedTracks.map((track) => {
                const share = (track.studentCount / total) * 100;
                return (
                  <Tr key={track.trackId}>
                    <Td>{track.trackName}</Td>
                    <TdNum align="right">{fmt(track.studentCount)}</TdNum>
                    <TdNum align="right">{share.toFixed(1)}%</TdNum>
                  </Tr>
                );
              })}
              <Tr className="bg-[#F7F8F6] font-semibold">
                <Td>
                  <b>Total</b>
                </Td>
                <TdNum align="right">{fmt(total)}</TdNum>
                <TdNum align="right">100.0%</TdNum>
              </Tr>
            </tbody>
          </Table>
        </TableWrap>
      )}
    </>
  );
}

/** Cohort enrolment section. */
function CohortSection({
  metrics,
}: { metrics: CbcMetrics }) {
  const { orderedCohorts, showCohortSection, total } = metrics;

  if (!showCohortSection) return null;

  return (
    <>
      <SectionHeading>Enrolments by cohort</SectionHeading>

      {orderedCohorts.length === 0 || total === 0 ? (
        <Card>
          <p className="mb-0 text-sm text-muted">
            No cohort data is available for {yearLabel(0)} yet.
          </p>
        </Card>
      ) : (
        <Card>
          <BarChart
            rows={metrics.cohortRows}
            labelKey="label"
            series={[{ k: 'value', label: 'Enrolments', c: '#958EB8' }]}
          />

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {orderedCohorts.map((cohort) => {
              const share = (cohort.studentCount / total) * 100;
              return (
                <div
                  key={cohort.cohort ?? 'cohort'}
                  className="flex items-center justify-between gap-3 rounded-md border border-line px-3 py-2"
                >
                  <span className="text-sm text-ink">{formatCohortLabel(cohort.cohort)}</span>
                  <span className="font-mono text-sm tabular-nums">
                    {fmt(cohort.studentCount)} · {share.toFixed(1)}%
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </>
  );
}

/** Graduate outcomes section. */
function GraduateOutcomes({
  metrics,
}: { metrics: CbcMetrics }) {
  const { outcomeData, isLoading, isError } = metrics;

  if (isLoading) {
    return (
      <div role="status" className="flex items-center gap-3 text-muted">
        <Loader className="h-5 w-5 animate-spin" />
        <span>Loading outcomes…</span>
      </div>
    );
  }

  if (isError || !outcomeData) {
    return (
      <Notice variant="err" title="Outcomes unavailable">
        <p>
          Graduate outcomes could not be loaded. Refresh the page or try again shortly.
        </p>
      </Notice>
    );
  }

  return (
    <>

      <p className="mb-3 text-[12.5px] text-muted">
        Outcomes cover all cohorts and are not filtered by the year selected above.
      </p>

      <Grid4>
        <Kpi
          label="Completed the programme"
          value={fmt(outcomeData.totalEnrolled)}
          sub="Girls who completed the Coding Boot Camp"
          accent="purple"
        />
        <Kpi
          label="Employed at 6 months"
          value={outcomeData.employedAt6Months?.percentage !== undefined ?
            `${(outcomeData.employedAt6Months?.percentage / 100 * 100).toFixed(1)}%` : '–'}
          sub="In full-time, part-time or self-employed work"
          accent="green"
        />
        <Kpi
          label="Employed at 12 months"
          value={outcomeData.employedAt12Months?.percentage !== undefined ?
            `${(outcomeData.employedAt12Months?.percentage / 100 * 100).toFixed(1)}%` : '–'}
          sub="In full-time, part-time or self-employed work"
          accent="green"
        />
        <Kpi
          label="Unemployed or transitioning at 12 months"
          value={outcomeData.unemployedAt12Months?.percentage !== undefined ?
            `${(outcomeData.unemployedAt12Months?.percentage / 100 * 100).toFixed(1)}%` : '–'}
          sub="Not working and not in further education"
          accent="purple"
        />
        <Kpi
          label="In further education"
          value={outcomeData.furtherEducation?.percentage !== undefined ?
            `${(outcomeData.furtherEducation?.percentage / 100 * 100).toFixed(1)}%` : '–'}
          sub="Pursuing further education or specialisation"
          accent="green"
        />
        <Kpi
          label="Fully engaged in tech"
          value={outcomeData.techEngagement?.fullyEngaged?.percentage !== undefined ?
            `${(outcomeData.techEngagement?.fullyEngaged?.percentage / 100 * 100).toFixed(1)}%` : '–'}
          sub="Technical skills are the core of the role, such as software development or data analytics"
          accent="green"
        />
        <Kpi
          label="Partially engaged in tech"
          value={outcomeData.techEngagement?.partiallyEngaged?.percentage !== undefined ?
            `${(outcomeData.techEngagement?.partiallyEngaged?.percentage / 100 * 100).toFixed(1)}%` : '–'}
          sub="Technical skills are used alongside other duties, such as product or digital operations"
          accent="purple"
        />
        <Kpi
          label="Time to first role"
          value={outcomeData.medianTimeToFirstRole !== undefined ?
            fmt(outcomeData.medianTimeToFirstRole) : '–'}
          sub="Median months from graduation, for graduates who found a role"
          accent="purple"
        />
      </Grid4>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Page                                                                       */

/**
 * Coding Boot Camp (CBC) participation page.
 *
 * Shows enrolment by track, cohort breakdown, and graduate outcomes.
 *
 * @param props.data - CBC response data from the API
 * @param props.year - Academic year filter (0 = all years)
 */
export function Cbc({ data, year }: { data: CbcResponse; year: number }) {
  const metrics = useCbcMetrics(data, year);

  return (
    <>
      <Eyebrow>Coding Boot Camp (CBC)</Eyebrow>
      <PageTitle>CBC participation</PageTitle>
      <Lede>
        How many girls enrolled in each Coding Boot Camp track in {yearLabel(year)}. A cohort
        breakdown appears when a single year is selected.
      </Lede>

      <EnrolmentOverview metrics={metrics} />

      {metrics.showCohortSection && (
        <CohortSection metrics={metrics} />
      )}

      <SectionHeading>Graduate outcomes</SectionHeading>
      <GraduateOutcomes metrics={metrics} />
    </>
  );
}

/** Format cohort label from cohort string. */
function formatCohortLabel(cohort: string | undefined | null): string {
  const value = String(cohort ?? '').trim().toLowerCase();
  if (!value) return 'Cohort';
  const label = value
    .split(/[-_\\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  return label ? `Cohort ${label}` : 'Cohort';
}
