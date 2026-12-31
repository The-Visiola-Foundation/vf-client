import type { BoardData } from '../types/mis';
import { fmt } from '../lib/format';
import { Card, Kpi } from '../components/ui/primitives';
import {
  Eyebrow,
  Grid2,
  Grid4,
  Heading,
  Lede,
  PageTitle,
  SectionHeading,
} from '../components/ui/layout';
import { BarChart, StackBar } from '../components/ui/charts';

const DASH = '–';

/**
 * KPI accent colours.
 * Each programme has one colour, used for every KPI in its card, so a colour
 * means "this programme". Outcome and status KPIs are the exception:
 * green = good result / consent on file, red = data gap.
 */
const ACCENT = {
  overall: 'blue',
  ascg: 'blue',
  cbc: 'purple',
  sc: 'green',
  good: 'green',
  gap: 'red',
} as const;

// TODO: replace with backend data.
// Source: Coding Boot Camp Impact Analysis and Report, 2016–2025 (alumni survey, early 2026)
const CBC_OUTCOMES = {
  surveyYear: 2026,
  graduates: 653,
  respondents: 138,
  tech: { fully: 36, partially: 20, notTech: 44 }, // % of respondents
  career: {
    fullTime: 54,
    partTime: 7,
    freelance: 7,
    furtherStudy: 19,
    unemployed: 13,
  }, // % of respondents
} as const;

// TODO: replace with backend data.
// Source: 2026 STEM Summer Camp Report (31 Aug 2026). Summer camp 2026 only.
const SSC_OUTCOMES = {
  year: 2026,
  participants: 97,
  matched: 77, // baseline + endline survey
  observed: 94, // facilitator observation, Day 2 and Day 5
  feedback: 96, // end-of-camp survey respondents
  belief: { baseline: 4.0, endline: 4.6 }, // "girls can be as good as boys", 1-5 scale
  practicalImprovedPct: 65, // % of observed participants who improved practical skills
  satisfiedPct: 94, // rated camp 4 or 5
  recommendPct: 100,
  confidenceIncreasedPct: 92,
  renewableInterestPct: 12, // named renewable energy as an interest at endline (0% at baseline)
  // Mean change, baseline to endline, 1-5 scale. All p < 0.05 (paired t-test).
  gains: [
    { measure: 'Belief girls can be as good as boys', change: 0.6 },
    { measure: 'Presentation confidence', change: 0.45 },
    { measure: 'Teamwork on technical projects', change: 0.44 },
    { measure: 'Engineering self-identity', change: 0.34 },
    { measure: 'Electronics troubleshooting', change: 0.31 },
  ],
} as const;

// "south africa" -> "South Africa"
const titleCase = (value: string) =>
  value
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

export function Board({ data }: { data: BoardData }) {
  const { ASCG, CBC, SC, consent, studentCountByYear } = data;
  const schools = ASCG?.schools;
  const since = 2017;
[2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]
  // ---- ASCG academic outcome (latest cohort) -------------------------------
  const academic = [...(ASCG?.academics ?? [])].sort((a, b) => b.year - a.year)[0];
  const studentsAnalysed = academic
    ? academic.improved + academic.stable + academic.declined
    : 0;
  const hasAcademic = !!academic && studentsAnalysed > 0;
  const improvedPct = hasAcademic
    ? ((academic.improved / studentsAnalysed) * 100).toFixed(1)
    : null;

  // ---- Countries ------------------------------------------------------------
  const countries = [
    ...new Set(
      (data?.countries ?? [])
        .map((x) => x.country?.trim().toLowerCase())
        .filter((x): x is string => Boolean(x)),
    ),
  ].map(titleCase);

  // ---- CBC graduate outcomes (hardcoded from impact report) ------------------
  const outcomes = CBC_OUTCOMES;
  const techRate = outcomes.tech.fully + outcomes.tech.partially;
  const employedRate = outcomes.career.fullTime + outcomes.career.partTime;
  const responseRate = Math.round((outcomes.respondents / outcomes.graduates) * 100);

  // ---- STEM Summer Camp outcomes (hardcoded from SSC 2026 report) ------------
  const ssc = SSC_OUTCOMES;

  // ---- Parental consent: "not recorded" is different from 0% ----------------
  // consentRate is a number. null/undefined means no data yet; 0 is a real 0%.
  const consentRate = consent?.consentRate;
  const consentRecorded = consentRate !== null && consentRate !== undefined;
  const consentText = consentRecorded ? `${consentRate}%` : 'Not recorded';

  // ---- STEM Camps -----------------------------------------------------------
  // const hasSsc = Number(SC?.sscEnrolments) > 0;
  // const hasDsc = Number(SC?.dscEnrolments) > 0;

  return (
    <>
      <Eyebrow>Board report</Eyebrow>
      <PageTitle>Board summary</PageTitle>
     <Lede>
  How many girls have joined each programme, and what has changed for them. All
  figures are totals; no individual records are shown.
</Lede>

      {/* Headline figures */}
      <Grid2>
        <Kpi
          label="Unique students"
          value={fmt(data.students)}
          accent={ACCENT.overall}
          sub="Each girl counted once, across all years and programmes"
        />
        <Kpi
          label="Countries"
          value={fmt(countries.length)}
          accent={ACCENT.overall}
          sub={countries.length ? countries.join(', ') : DASH}
        />
      </Grid2>

      {/* Headline trend */}
      <div className="mt-3.5">
        <Card>
          <SectionHeading>First-time students by year</SectionHeading>
          <BarChart
            rows={studentCountByYear ?? []}
            labelKey="year"
            series={[{ k: 'count', label: 'First-time students', c: '#00A3DA' }]}
          />
          <p className="mb-0 mt-2 text-[12.5px] text-muted">
            Each girl is counted once, in the year she first enrolled.
          </p>
        </Card>
      </div>

      <Heading>Breakdown by programme</Heading>

      <div className="space-y-3.5">
        {/* ASCG */}
        <Card>
          <SectionHeading>After-School STEM Clubs for Girls (ASCG)</SectionHeading>
          <Grid4>
            <Kpi
              label="ASCG · unique students"
              value={fmt(ASCG?.uniqueStudents ?? 0)}
              sub={since != null ? `Since ${since}` : 'Start year not recorded'}
              accent={ACCENT.ascg}
            />
            <Kpi
              label="ASCG · returning students"
              value={fmt(ASCG?.returningParticipations ?? 0)}
              sub="Girls who took part in more than one year"
              accent={ACCENT.ascg}
            />
            <Kpi
              label="Schools"
              value={schools != null ? fmt(schools) : DASH}
              sub="Schools in the FCT taking part"
              accent={ACCENT.ascg}
            />
            <Kpi
              label="Girls whose GPA improved"
              value={improvedPct !== null ? `${improvedPct}%` : DASH}
              sub={
                hasAcademic
                  ? `Term 1 to term 3, ${academic.year} cohort · ${fmt(studentsAnalysed)} girls with results for both terms`
                  : 'No grades recorded yet'
              }
              accent={hasAcademic ? ACCENT.good : ACCENT.ascg}
            />
            <Kpi
              label="Parental consent on file"
              value={consentText}
              sub={
                consentRecorded
                  ? 'Share of ASCG students with consent on file'
                  : 'Consent has not been recorded yet'
              }
              accent={consentRecorded ? ACCENT.good : ACCENT.gap}
            />
          </Grid4>

          {hasAcademic && (
            <div className="mt-4">
              <SectionHeading>Change in GPA, term 1 to term 3 · {academic.year} cohort</SectionHeading>
              <StackBar
                total={studentsAnalysed}
                segments={[
                  { label: 'GPA increased', v: academic.improved, c: '#9EC83E' },
                  { label: 'GPA stable', v: academic.stable, c: '#958EB8' },
                  { label: 'GPA decreased', v: academic.declined, c: '#D8232A' },
                ]}
              />
            </div>
          )}
        </Card>

        {/* Coding Boot Camp */}
        <Card>
          <SectionHeading>Coding Boot Camp (CBC)</SectionHeading>
          <Grid2>
            <Kpi
              label="Coding Boot Camp · unique students"
              value={fmt(CBC?.uniqueStudents)}
              accent={ACCENT.cbc}
              sub={CBC?.since != null ? `Since ${CBC.since}` : 'Start year not recorded'}
            />
            <Kpi
              label="Coding Boot Camp · returning students"
              value={fmt(CBC?.returningParticipations)}
              accent={ACCENT.cbc}
              sub="Girls who enrolled more than once in CBC"
            />
            <Kpi
              label="Learning tracks"
              value={fmt(CBC?.trackCount)}
              accent={ACCENT.cbc}
              sub={CBC?.since != null ? `Offered since ${CBC.since}` : DASH}
            />
          </Grid2>

          <div className="mt-4">
            <SectionHeading>
              What graduates are doing now · {outcomes.surveyYear} alumni survey
            </SectionHeading>

            <Grid4>
              <Kpi
                label="Working in tech"
                value={`${techRate}%`}
                accent={ACCENT.good}
                sub="Of graduates who replied, in tech roles fully or partly"
              />
              <Kpi
                label="Fully in tech"
                value={`${outcomes.tech.fully}%`}
                accent={ACCENT.good}
                sub="Of graduates who replied, e.g. software development, data analytics"
              />
              <Kpi
                label="In employment"
                value={`${employedRate}%`}
                accent={ACCENT.good}
                sub="Of graduates who replied, working full-time or part-time"
              />
              <Kpi
                label="Studying further"
                value={`${outcomes.career.furtherStudy}%`}
                accent={ACCENT.cbc}
                sub="Of graduates who replied, in further education or training"
              />
            </Grid4>

            <div className="mt-4 space-y-4">
              <div>
                <SectionHeading>Level of tech engagement</SectionHeading>
                <StackBar
                  total={100}
                  segments={[
                    { label: 'Fully in tech', v: outcomes.tech.fully, c: '#9EC83E' },
                    { label: 'Partially in tech', v: outcomes.tech.partially, c: '#958EB8' },
                    { label: 'Outside tech', v: outcomes.tech.notTech, c: '#C9CED6' },
                  ]}
                />
              </div>

              <div>
                <SectionHeading>Primary career outcome</SectionHeading>
                <StackBar
                  total={100}
                  segments={[
                    { label: 'Employed full-time', v: outcomes.career.fullTime, c: '#00A3DA' },
                    { label: 'Employed part-time', v: outcomes.career.partTime, c: '#6CC4E8' },
                    { label: 'Freelance / entrepreneur', v: outcomes.career.freelance, c: '#958EB8' },
                    { label: 'Further study', v: outcomes.career.furtherStudy, c: '#9EC83E' },
                    { label: 'Unemployed / transitioning', v: outcomes.career.unemployed, c: '#D8232A' },
                  ]}
                />
              </div>
            </div>

            <p className="mb-0 mt-2 text-[12.5px] text-muted">
              {fmt(outcomes.respondents)} of {fmt(outcomes.graduates)} graduates replied
              ({responseRate}%), 6 to 12 months after finishing. Percentages are of those who
              replied, so they may not match all graduates.
            </p>
          </div>
        </Card>

        {/* STEM Camps */}
        <Card>
          <SectionHeading>STEM Camps</SectionHeading>
          <Grid4>
            <Kpi
              label="Unique students"
              value={fmt(SC?.uniqueStudents)}
              accent={ACCENT.sc}
              sub="Since 2015, each girl counted once, across all STEM camps"
            />
            <Kpi
              label="Total enrolments"
              value={fmt(SC?.totalEnrolments)}
              accent={ACCENT.sc}
              sub="A girl attending more than one camp is counted each time"
            />
            <Kpi
              label="Girls who came back"
              value={fmt(SC?.studentsWithRepeatEnrolments)}
              accent={ACCENT.sc}
              sub="Girls who attended more than one camp"
            />
          </Grid4>


          <div className="mt-4">
            <SectionHeading>
              {ssc.year} STEM Summer Camp results · {fmt(ssc.participants)} girls
            </SectionHeading>

            <Grid4>
              <Kpi
                label="Belief that girls can be as good as boys in engineering"
                value={`${ssc.belief.baseline.toFixed(1)} → ${ssc.belief.endline.toFixed(1)}`}
                accent={ACCENT.good}
                sub={`Average score out of 5, before and after · ${fmt(ssc.matched)} girls`}
              />
              <Kpi
                label="Girls whose practical skills improved"
                value={`${ssc.practicalImprovedPct}%`}
                accent={ACCENT.good}
                sub={`Seen by facilitators, Day 2 to Day 5 · ${fmt(ssc.observed)} girls`}
              />
              <Kpi
                label="Girls who said the camp raised their confidence in STEM"
                value={`${ssc.confidenceIncreasedPct}%`}
                accent={ACCENT.good}
                sub={`End-of-camp survey · ${fmt(ssc.feedback)} girls`}
              />
              <Kpi
                label="Rated the camp 4 or 5 out of 5"
                value={`${ssc.satisfiedPct}%`}
                accent={ACCENT.good}
                sub={`${ssc.recommendPct}% would recommend it · ${fmt(ssc.feedback)} girls`}
              />
            </Grid4>

            <p className="mb-0 mt-2 text-[12.5px] text-muted">
              Results are for the {ssc.year} summer camp only, not the December camps or
              earlier years. Belief and confidence scores come from the girls' own answers to
              surveys.
            </p>
          </div>
        </Card>
      </div>

      {/* <SectionHeading>Cost per outcome</SectionHeading>
      <EmptyState title="Cost per outcome not available yet">
        Annual spend per programme is needed to calculate cost per student and cost per
        improved student.
      </EmptyState> */}
    </>
  );
}