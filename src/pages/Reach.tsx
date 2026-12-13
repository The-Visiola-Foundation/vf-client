import type { ReachPayload } from '../types/mis';
import { fmt } from '../lib/format';
import { Card, Kpi } from '../components/ui/primitives';
import {
  Eyebrow,
  Grid4,
  Lede,
  PageTitle,
  SectionHeading,
} from '../components/ui/layout';
import { BarChart } from '../components/ui/charts';
import { Table, TableWrap, Td, TdNum, Th, Tr } from '../components/ui/table';

export function Reach({ data }: { data: ReachPayload }) {
  const T = data;

  const programs = T.programs ?? [];
  const programById = (id: string) => programs.find((p) => p.id === id);

  const rows = (data.yearly.yearlyStats ?? []).map((r) => ({
    year: r.year,
    n: r.newStudents,
    r: r.returningStudents,
    c: r.unclassifiedStudents,
    p: r.newStudents + r.returningStudents + r.unclassifiedStudents,
  }));
  const totalNew = rows.reduce((a, b) => a + b.n, 0);
  const totalRet = rows.reduce((a, b) => a + b.r, 0);
  const totalUnknown = rows.reduce((a, b) => a + b.c, 0);
  const totalEnrolled = rows.reduce((a, b) => a + b.p, 0);

  return (
    <>
      <Eyebrow>Indicator 1</Eyebrow>
      <PageTitle>Reach and enrolment</PageTitle>
      <Lede>
        How many girls joined our programmes each year, split into first-time girls and
        girls who came back. The unique student figures count each girl once, however many
        years she took part.
      </Lede>

      <Grid4>
        <Kpi
          label="After-School STEM Clubs for Girls · unique students"
          value={fmt(programById('ascg')?.uniqueStudents)}
          // sub={programById('ascg')?.since != null ? `Since ${programById('ascg')?.since}` : 'Start year not recorded'}
          sub="Since 2017"
          accent="blue"
        />

        {/* <Kpi
          label="Outreach · unique students"
          value={fmt(programById('outreach')?.uniqueStudents)}
          sub={programById('outreach')?.since != null ? `Since ${programById('outreach')?.since}` : 'Backend only'}
          accent="blue"
        /> */}

        <Kpi
          label="Coding Boot Camp · unique students"
          value={fmt(programById('cbc')?.uniqueStudents)}
          // sub={programById('cbc')?.since != null ? `Since ${programById('cbc')?.since}` : 'Start year not recorded'}
          sub="Since 2016"
          accent="purple"
        />
        <Kpi
          label="STEM Camps · unique students"
          value={fmt(programById('sc')?.uniqueStudents)}
          // sub={programById('sc')?.since != null ? `Since ${programById('sc')?.since}` : 'Start year not recorded'}
          sub="Since 2015"
          accent="green"
        />
      </Grid4>

      <SectionHeading>First-time and returning girls, by year</SectionHeading>
      <Card>
        <BarChart
          rows={rows}
          labelKey="year"
          series={[
            { k: 'n', label: 'First-time', c: '#00A3DA' },
            { k: 'r', label: 'Returning', c: '#958EB8' },
            { k: 'c', label: 'Unknown', c: '#F5A623' },
          ]}
        />
      </Card>

      <TableWrap className="mt-3.5">
        <Table>
          <thead>
            <tr>
              <Th>Year</Th>
              <Th align="right">First-time</Th>
              <Th align="right">Returning</Th>
              <Th align="right">Unknown</Th>
              <Th align="right">Total</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <Tr key={r.year}>
                <Td className="font-mono tabular-nums">{r.year}</Td>
                <TdNum align="right">{fmt(r.n)}</TdNum>
                <TdNum align="right">{fmt(r.r)}</TdNum>
                <TdNum align="right">{fmt(r.c)}</TdNum>
                <TdNum align="right">{fmt(r.p)}</TdNum>
              </Tr>
            ))}
            <tr className="bg-paper font-bold">
              <Td>All years</Td>
              <TdNum align="right">{fmt(totalNew)}</TdNum>
              <TdNum align="right">{fmt(totalRet)}</TdNum>
              <TdNum align="right">{fmt(totalUnknown)}</TdNum>
              <TdNum align="right">{fmt(totalEnrolled)}</TdNum>
            </tr>
          </tbody>
        </Table>
      </TableWrap>

      <p className="mb-0 mt-2 text-[12.5px] text-muted">
        Unknown means we could not tell whether the girl was new or returning. A girl who
        returns is counted again in each year she takes part, so the yearly totals add up to
        more than the number of unique students.
      </p>

      {/* <Notice variant="warn" className="mt-4" title="Returning students are probably undercounted">
        <p>
          We can only spot a returning girl when her last name, date of birth and school all
          match a previous year. A girl who changed school shows up as new. The 2025 Impact
          Report counts 823 returning students, but this register finds {fmt(totalRet)}
          across all eight years. The likely cause is that we have no student ID.
        </p>
      </Notice>

      <Notice variant="warn" title="Check before publishing a cumulative figure">
        <p>
          The 2025 Impact Report says 3,004 girls were trained in 2025. This register has{' '}
          {fmt(rows2025?.p)} records with a joining year of 2025. The two may count different
          things: the year a girl joined, and the year she was trained. We need to settle
          which one we mean before using either figure outside the organisation.
        </p>
      </Notice> */}
    </>
  );
}