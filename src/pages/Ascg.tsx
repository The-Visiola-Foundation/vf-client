import { useMemo } from 'react';
import { NavLink } from 'react-router-dom';
import type { AscgAcademicResponse } from '../types/mis';
import { pct } from '../lib/format';
import { Card, Kpi, Notice } from '../components/ui/primitives';
import {
  Eyebrow,
  Grid2,
  Grid4,
  Lede,
  Legend,
  PageTitle,
  SectionHeading,
} from '../components/ui/layout';
import { BarChart, LineChart, StackBar } from '../components/ui/charts';
import { Table, TableWrap, Td, TdNum, Th, Tr } from '../components/ui/table';

/* -------------------------------------------------------------------------- */
/* Constants                                                                  */
/* -------------------------------------------------------------------------- */

const PALETTE = {
  green: '#9EC83E',
  blue: '#00A3DA',
  purple: '#958EB8',
  red: '#D8232A',
} as const;

const CHANGE_COLORS = {
  improved: PALETTE.green,
  stable: PALETTE.purple,
  declined: PALETTE.red,
} as const;

const BAND_COLORS = {
  excellent: PALETTE.green,
  good: PALETTE.blue,
  fair: PALETTE.purple,
  poor: PALETTE.red,
} as const;

/** GPA scale: letter grades map to 0 (F) through 5 (A). */
const GPA_MIN = 0;
const GPA_MAX = 5;
const GPA_CHART_PADDING = 0.2;

/** A GPA change within this value counts as "stable". Used in logic and copy. */
const STABLE_THRESHOLD = 0.1;
const THRESHOLD_LABEL = STABLE_THRESHOLD.toFixed(2);

/** Show the thin-term notice when the latest term's cohort share is this many
 *  percentage points below the best earlier term. */
const THIN_TERM_GAP_POINTS = 10;

const FIRST_TERM = 'Term 1';
const LAST_TERM = 'Term 3';

/* -------------------------------------------------------------------------- */
/* Types                                                                      */
/* -------------------------------------------------------------------------- */

type GpaRecord = AscgAcademicResponse['records']['gpa'][number];
type GpaTrendRow = AscgAcademicResponse['gpaTrend'][number];
type GradeRow = AscgAcademicResponse['records']['grades'][number];
type SchoolStat = AscgAcademicResponse['schoolStats'][number];

interface GpaSeries {
  terms: string[];
  values: number[];
  lo: number;
  hi: number;
}

interface ThinTermNotice {
  term: string;
  termPct: number;
  comparedTerm: string;
  comparedPct: number;
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

/** "Term 2" -> 2. Returns 0 when there is no number. */
const termNumber = (term: string): number =>
  Number(term.match(/\d+/)?.[0] ?? 0);

/** "42%" | 42 | null -> 42. Returns 0 for anything non-numeric. */
const parsePercent = (value: string | number | null | undefined): number => {
  const n = Number(String(value ?? '0').replace(/%/g, ''));
  return Number.isFinite(n) ? n : 0;
};

/** Safe percentage: 0 instead of NaN/Infinity when total is 0. */
const share = (part: number, total: number): number =>
  total > 0 ? (part / total) * 100 : 0;

const plural = (count: number, singular: string, pluralForm = `${singular}s`) =>
  `${count.toLocaleString()} ${count === 1 ? singular : pluralForm}`;

/** Two-decimal GPA; em dash when missing or non-numeric. */
const formatGpa = (value: string | number | null | undefined): string => {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(2) : '—';
};

/**
 * Sorts GPA records by term number, drops non-numeric values and computes
 * chart bounds clamped to the 0-5 scale. Labels and values come from the same
 * array, so they cannot drift out of step.
 */
function buildGpaSeries(records: GpaRecord[]): GpaSeries {
  const rows = records
    .map((r) => ({ term: r.term, value: Number(r.gpa) }))
    .filter((r) => Number.isFinite(r.value))
    .sort((a, b) => termNumber(a.term) - termNumber(b.term));

  const values = rows.map((r) => r.value);
  if (values.length === 0) {
    return { terms: [], values, lo: GPA_MIN, hi: GPA_MAX };
  }

  const lo = Math.max(
    GPA_MIN,
    Math.floor(Math.min(...values) * 10) / 10 - GPA_CHART_PADDING,
  );
  const hi = Math.min(
    GPA_MAX,
    Math.ceil(Math.max(...values) * 10) / 10 + GPA_CHART_PADDING,
  );

  return { terms: rows.map((r) => r.term), values, lo, hi };
}

function countSchools(schoolStats: SchoolStat[]) {
  return {
    total: schoolStats.length,
    junior: schoolStats.filter((s) => s.category === 'junior').length,
    senior: schoolStats.filter((s) => s.category === 'senior').length,
  };
}

/**
 * Flags when the latest term covers a much smaller share of the cohort than an
 * earlier term, so its average may not represent everyone.
 */
function getThinTermNotice(gpaTrend: GpaTrendRow[]): ThinTermNotice | null {
  if (gpaTrend.length < 2) return null;

  const rows = [...gpaTrend]
    .sort((a, b) => termNumber(a.term) - termNumber(b.term))
    .map((r) => ({ term: r.term, pct: parsePercent(r.percentage) }));

  const latest = rows[rows.length - 1];
  const best = rows.slice(0, -1).reduce((a, b) => (b.pct > a.pct ? b : a));

  if (best.pct - latest.pct < THIN_TERM_GAP_POINTS) return null;

  return {
    term: latest.term,
    termPct: latest.pct,
    comparedTerm: best.term,
    comparedPct: best.pct,
  };
}

/** Subjects ordered by share of paired students who improved, highest first. */
function sortGradesByImprovement(grades: GradeRow[]): GradeRow[] {
  const rate = (g: GradeRow) => share(g.improved, g.paired);
  return [...grades].sort((a, b) => rate(b) - rate(a) || b.paired - a.paired);
}

/* -------------------------------------------------------------------------- */
/* Derived data hook                                                          */
/* -------------------------------------------------------------------------- */

function useAscgMetrics(data: AscgAcademicResponse) {
  return useMemo(() => {
    const {
      gpaTrend = [],
      performanceByTerm = [],
      records,
      summary,
      schoolStats = [],
    } = data;

    const gpaSeries = buildGpaSeries(records.gpa);

    return {
      summary,
      gpaTrend,
      performanceByTerm,
      gpaSeries,
      gpaByTerm: Object.fromEntries(
        gpaSeries.terms.map((term, i) => [term, gpaSeries.values[i]]),
      ) as Record<string, number>,
      gradeRows: sortGradesByImprovement(records.grades),
      schools: countSchools(schoolStats),
      thinTermNotice: getThinTermNotice(gpaTrend),
      hasAcademicData: summary.totalRecords > 0,
    };
  }, [data]);
}

type AscgMetrics = ReturnType<typeof useAscgMetrics>;

/* -------------------------------------------------------------------------- */
/* Sections                                                                   */
/* -------------------------------------------------------------------------- */

function EmptyCard({ children }: { children: string }) {
  return (
    <Card>
      <p className="mb-0 text-sm text-muted">{children}</p>
    </Card>
  );
}

function EnrolmentSection({
  summary,
  schools,
  year,
}: Pick<AscgMetrics, 'summary' | 'schools'> & { year: number }) {
  return (
    <>
      <SectionHeading>Enrolment</SectionHeading>

      <Grid2>
        <Kpi
          label="Total enrolments"
          value={(summary.totalParticipation ?? 0).toLocaleString()}
          sub={`All ASCG enrolments in ${year}`}
          accent="blue"
        />
        <Kpi
          label="First-time students"
          value={(summary.uniqueParticipation ?? 0).toLocaleString()}
          sub="Enrolled for the first time"
          accent="green"
        />
        <Kpi
          label="Returning students"
          value={(summary.returningParticipation ?? 0).toLocaleString()}
          sub="Enrolled in an earlier year"
          accent="purple"
        />
        <Kpi
          label="Schools"
          value={schools.total.toLocaleString()}
          sub={`Across ${plural(schools.junior, 'junior secondary school')} and ${plural(
            schools.senior,
            'senior secondary school',
          )} in the FCT`}
          accent="red"
        />
      </Grid2>

      <div className="mt-3 flex items-center gap-2.5">
        <NavLink
          to="/filters"
          className="rounded-[7px] border border-line-2 bg-card px-3 py-1.5 text-[13px] font-semibold text-ink hover:bg-line-2"
        >
          View enrolment records
        </NavLink>
      </div>
    </>
  );
}

function ChangeKpis({
  summary,
  gpaByTerm,
}: Pick<AscgMetrics, 'summary' | 'gpaByTerm'>) {
  const { totalRecords, improved, stable, declined, netGpaChange } = summary;
  const first = gpaByTerm[FIRST_TERM];
  const last = gpaByTerm[LAST_TERM];

  return (
    <Grid4>
      <Kpi
        label="GPA increased"
        value={pct(share(improved, totalRecords))}
        sub={`${improved} of ${totalRecords} with grades in term 1 and term 3`}
        accent="green"
      />
      <Kpi
        label="GPA stable"
        value={pct(share(stable, totalRecords))}
        sub={`${stable} whose GPA changed by ${THRESHOLD_LABEL} or less`}
        accent="purple"
      />
      <Kpi
        label="GPA decreased"
        value={pct(share(declined, totalRecords))}
        sub={`${declined} whose GPA fell by more than ${THRESHOLD_LABEL}`}
        accent="red"
      />
      <Kpi
        label="Average GPA change, term 1 to 3"
        value={netGpaChange}
        sub={`Term 1 average ${first?.toFixed(2) ?? '—'} → ${last?.toFixed(2) ?? '—'
          } (out of 5.00)`}
        accent="blue"
      />
    </Grid4>
  );
}

function GpaTrend({
  gpaSeries,
  gpaTrend,
  thinTermNotice,
}: Pick<AscgMetrics, 'gpaSeries' | 'gpaTrend' | 'thinTermNotice'>) {
  if (gpaTrend.length === 0 || gpaSeries.values.length === 0) {
    return <EmptyCard>No GPA trend data is available for this year.</EmptyCard>;
  }

  const summaryText = gpaSeries.terms
    .map((term, i) => `${term}: ${gpaSeries.values[i].toFixed(2)}`)
    .join('; ');

  return (
    <>
      <Card>
        <LineChart
          pts={gpaSeries.values}
          lo={gpaSeries.lo}
          hi={gpaSeries.hi}
          labels={gpaSeries.terms}
        />
        <p className="sr-only">Average GPA by term. {summaryText}.</p>

        <Legend>
          {gpaTrend.map((x) => (
            <span key={x.term}>
              <b className="font-mono tabular-nums">{x.term}</b> ·{' '}
              {x.numberOfRecords} students with a GPA ({x.percentage}% of cohort)
            </span>
          ))}
        </Legend>
      </Card>

      {thinTermNotice && (
        <Notice
          variant="warn"
          className="mt-3.5"
          title={`${thinTermNotice.term} covers fewer students`}
        >
          <p>
            Only {thinTermNotice.termPct}% of the cohort has a{' '}
            {thinTermNotice.term} GPA, against {thinTermNotice.comparedPct}% for{' '}
            {thinTermNotice.comparedTerm}. Because the gap falls at the end of
            the year, end-of-year reporting drop-off cannot be ruled out, and
            the {thinTermNotice.term} average may not represent the whole
            cohort.
          </p>
        </Notice>
      )}
    </>
  );
}

function ChangeBar({ summary }: Pick<AscgMetrics, 'summary'>) {
  return (
    <Card>
      <StackBar
        total={summary.totalRecords}
        segments={[
          {
            label: `GPA increased (rose by more than ${THRESHOLD_LABEL})`,
            v: summary.improved,
            c: CHANGE_COLORS.improved,
          },
          {
            label: `GPA stable (within ${THRESHOLD_LABEL})`,
            v: summary.stable,
            c: CHANGE_COLORS.stable,
          },
          {
            label: `GPA decreased (fell by more than ${THRESHOLD_LABEL})`,
            v: summary.declined,
            c: CHANGE_COLORS.declined,
          },
        ]}
      />
    </Card>
  );
}

function SubjectTable({ gradeRows }: Pick<AscgMetrics, 'gradeRows'>) {
  if (gradeRows.length === 0) {
    return (
      <EmptyCard>No subject movement data is available for this year.</EmptyCard>
    );
  }

  return (
    <TableWrap>
      <Table>
        <thead>
          <tr>
            <Th>Subject</Th>
            <Th align="right">Paired</Th>
            <Th align="right">Avg. term 1</Th>
            <Th align="right">Avg. term 2</Th>
            <Th align="right">Avg. term 3</Th>
            <Th align="right">GPA increased</Th>
            <Th align="right">GPA stable</Th>
            <Th align="right">GPA decreased</Th>
            <Th align="right">% improved</Th>
          </tr>
        </thead>
        <tbody>
          {gradeRows.map((item) => (
            <Tr key={item.subject}>
              <Td>
                <b>{item.subject}</b>
              </Td>
              <TdNum>{item.paired}</TdNum>
              <TdNum>{formatGpa(item.term1)}</TdNum>
              <TdNum>{formatGpa(item.term2)}</TdNum>
              <TdNum>{formatGpa(item.term3)}</TdNum>
              <TdNum>{item.improved}</TdNum>
              <TdNum>{item.stable}</TdNum>
              <TdNum>{item.declined}</TdNum>
              <TdNum>{pct(share(item.improved, item.paired))}</TdNum>
            </Tr>
          ))}
        </tbody>
      </Table>
    </TableWrap>
  );
}

function PerformanceBands({
  performanceByTerm,
}: Pick<AscgMetrics, 'performanceByTerm'>) {
  if (performanceByTerm.length === 0) {
    return (
      <EmptyCard>No performance band data is available for this year.</EmptyCard>
    );
  }

  return (
    <Card>
      <BarChart
        rows={performanceByTerm}
        labelKey="term"
        series={[
          { k: 'excellent', label: 'Excellent (4.0–5.0)', c: BAND_COLORS.excellent },
          { k: 'good', label: 'Good (3.0–3.9)', c: BAND_COLORS.good },
          { k: 'fair', label: 'Fair (2.0–2.9)', c: BAND_COLORS.fair },
          { k: 'poor', label: 'Poor (below 2.0)', c: BAND_COLORS.poor },
        ]}
      />
      <p className="mb-0 mt-2 text-[12.5px] text-muted">
        Band counts are not comparable across terms.
      </p>
    </Card>
  );
}

function AcademicSection({ metrics }: { metrics: AscgMetrics }) {
  const {
    summary,
    gpaByTerm,
    gpaSeries,
    gpaTrend,
    thinTermNotice,
    gradeRows,
    performanceByTerm,
  } = metrics;

  return (
    <>
      <SectionHeading>Academic performance</SectionHeading>
      <Lede>
        Letter grades are converted to a 5.0 scale (A = 5 to F = 0), checked
        against the Foundation's term averages.
      </Lede>

      <ChangeKpis summary={summary} gpaByTerm={gpaByTerm} />

      <SectionHeading>Average GPA by term</SectionHeading>
      <GpaTrend
        gpaSeries={gpaSeries}
        gpaTrend={gpaTrend}
        thinTermNotice={thinTermNotice}
      />

      <SectionHeading>Change in GPA, term 1 to term 3</SectionHeading>
      <ChangeBar summary={summary} />

      <SectionHeading>Change by subject</SectionHeading>
      <SubjectTable gradeRows={gradeRows} />

      <SectionHeading>Performance bands by term</SectionHeading>
      <PerformanceBands performanceByTerm={performanceByTerm} />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Page                                                                       */
/* -------------------------------------------------------------------------- */

export function Ascg({
  data,
  year,
}: {
  data: AscgAcademicResponse;
  year: number;
}) {
  const metrics = useAscgMetrics(data);

  return (
    <>
      <Eyebrow>After-School STEM Clubs for Girls (ASCG)</Eyebrow>
      <PageTitle>ASCG enrolment and academic results</PageTitle>
      <Lede>
        Enrolment and academic results for ASCG students: first-time and
        returning students, GPA by term, and movement across subjects.
      </Lede>

      <EnrolmentSection
        summary={metrics.summary}
        schools={metrics.schools}
        year={year}
      />

      {metrics.hasAcademicData ? (
        <AcademicSection metrics={metrics} />
      ) : (
        <Notice
          variant="warn"
          className="mt-3.5"
          title="Academic results not available"
        >
          <p>
            Academic performance records are not available for {year}. ASCG
            enrolment statistics are displayed above.
          </p>
        </Notice>
      )}
    </>
  );
}