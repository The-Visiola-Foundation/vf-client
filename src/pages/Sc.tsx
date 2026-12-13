import { NavLink } from 'react-router-dom';
import {
  Eyebrow,
  Grid4,
  Heading,
  Lede,
  PageTitle,
  SectionHeading,
} from '../components/ui/layout';

import { fmt } from '../lib/format';
import { SCResponse } from '../types/mis';
import { Card, Kpi, Notice } from '../components/ui/primitives';

/* -------------------------------------------------------------------------- */
/* Components                                                                 */

/** Enrolment overview section with KPIs. */
function EnrolmentOverview({
  total,
  sscCount,
  dscCount,
  hasMetrics,
  unique,
  yearLabel,
}: {
  total: number;
  unique:number;
  sscCount: number;
  dscCount: number;
  hasMetrics: boolean;
  yearLabel: (year: number) => string;
}) {
  return (
    <>
      <SectionHeading>Enrolment overview</SectionHeading>

      <Grid4>
          <Kpi
          label="Unique students"
          value={fmt(unique)}
          sub="Each student counted once, across all STEM camps"
          accent="blue"
        />
        <Kpi
          label="Total enrolments"
          value={fmt(total)}
          sub="Summer and December camps combined"
          accent="purple"
        />

        {sscCount ? <Kpi
          label="STEM Summer Camp"
          value={fmt(sscCount)}
          accent="green"
          sub={`Enrolments in the summer camp${yearLabel(0) ? '' : 's'}`}
        /> : undefined}

        {dscCount ? <Kpi
          label="December STEM Camps"
          value={fmt(dscCount)}
          accent="red"
          sub={`Enrolments in the December camp${!!(0) ? '' : 's'}`}
        /> : undefined}
      </Grid4>


      <div className="my-3.25 flex items-center gap-2.5">
        <NavLink
          to="/sc-participation"
          className="rounded-[7px] border border-line-2 bg-card px-3 py-1.5 text-[13px] font-semibold text-ink hover:bg-line-2"
        >
          View STEM Camps participation records
        </NavLink>
      </div>



      {/* Metrics Breakdown */}
      {!hasMetrics ? (
        <Notice
          variant='info'
          title="Impact figures not available"
          className='my-5'
        >
          <p>
            No impact records for {yearLabel(0)}. Enrolment figures above are still shown.
          </p>
        </Notice>
      ) : (
        <Card
          className='my-5 pt-2'
        >
          <Heading>STEM Camp impact figures</Heading>
        </Card>
      )}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Page                                                                       */

/**
 * STEM Camps (SC) participation page.
 *
 * Shows enrolment by STEM Summer Camp and December STEM Camps.
 *
 * @param props.data - SC response data from the API
 * @param props.year - Academic year filter
 */
export function SC({ data, year }: { data: SCResponse, year: number }) {
  const total = Number.isFinite(data?.total) ? data.total : 0;
  const sscCount = Number.isFinite(data?.sscCount) ? data.sscCount : 0;
  const dscCount = Number.isFinite(data?.dscCount) ? data.dscCount : 0;
  const unique = Number.isFinite(data?.uniqueStudentCount) ? data.uniqueStudentCount : 0;
  const hasMetrics = data?.metrics?.length > 0;

  const yearLabel = (year: number) => (year === 0 ? 'All years' : String(year));

  return (
    <>
      <Eyebrow>STEM Camps (SC)</Eyebrow>
      <PageTitle>STEM Camps participation</PageTitle>
      <Lede>
        Students enrolled in the STEM Summer Camp and the December STEM Camps in {yearLabel(year)}.
      </Lede>

      <EnrolmentOverview
        total={total}
        unique={unique}
        sscCount={sscCount}
        dscCount={dscCount}
        hasMetrics={hasMetrics}
        yearLabel={yearLabel}
      />
    </>
  );
}
