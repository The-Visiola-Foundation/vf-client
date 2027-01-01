import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import type { School, Student, StudentSubjectGrade, Track } from '../types/mis';
import {
  useDeleteStudent,
  useDeleteStudentSection,
  useSaveStudentSection,
  useSchools,
  useTracks,
  useUpdateStudent,
  useSaveStudentGrade,
  useDeleteStudentGrade,
} from '../queries/useRegister';
import { useSession } from '../queries/useSession';
import type {
  AscgParticipationPayload,
  AscgProfilePayload,
  CbcParticipationPayload,
  CbcProfilePayload,
  ScParticipationPayload,
} from '../lib/api';
import { queryOptionFactories } from '../queries/options';
import { queryKeys } from '../queries/keys';
import { ageOf, fmt } from '../lib/format';
import { Eyebrow, Grid4, Heading, PageTitle } from '../components/ui/layout';
import { Blank, Card, Kpi, Notice } from '../components/ui/primitives';
import { MissingDobBadge } from '../components/register/MissingDobBadge';
import { Table, TableWrap, Td, Th, Tr } from '../components/ui/table';
import {
  CbcOutcome,
  PriorTechEducation,
  PriorTechExperience,
  TechEngagement,
} from '../types/backend';

/**
 * CRUD editing is enabled for all section types.
 */

type EditorType =
  | 'student'
  | 'ascg-profile'
  | 'cbc-profile'
  | 'ascg-participation'
  | 'cbc-participation'
  | 'sc-participation';

type SectionEditorType = Exclude<EditorType, 'student'>;

interface ParticipationRecord {
  id: string;
  entityId: number;
  program: 'ASCG' | 'CBC' | 'SC';
  year: number | string;
  detail: string;
  venue: string | null;
  source: 'ascg' | 'cbc' | 'sc';
  raw: Record<string, unknown>;
}

interface FormField {
  name: string;
  label: string;
  /** Any HTML input type, plus 'checkbox', 'school', and 'track'. */
  type?: string;
  placeholder?: string;
  options?: Array<string | { value: string; label: string }>;
}


// type ConsentChoice = 'unknown' | 'yes' | 'no';

const inputClass =
  'w-full rounded-[6px] border border-line-2 bg-card px-3 py-2 text-[13px] text-ink outline-none focus:border-vf-blue';

interface SubjectOption { id: string; name: string }

type LetterGrade = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

interface GradeFormState {
  year: string;
  term: string;
  values: Record<string, string>;
  /** Saved grades for the currently selected year/term, used to detect real changes. */
  baseline: Record<string, string>;
}

interface GradeChange {
  subject: SubjectOption;
  selectedGrade: LetterGrade | null;
  existing?: StudentSubjectGrade;
}

function gradeSubjectId(grade: StudentSubjectGrade): string | undefined {
  if (grade.subjectId) return grade.subjectId;
  if (grade.subject && typeof grade.subject === 'object') return grade.subject.id;
  return undefined;
}

function gradeSubjectName(grade: StudentSubjectGrade): string | undefined {
  if (typeof grade.subject === 'string') return grade.subject;
  if (grade.subject && typeof grade.subject === 'object') return grade.subject.name ?? grade.subject.subject;
  return undefined;
}

function gradeSubjectIdFor(grade: StudentSubjectGrade, subjects: SubjectOption[]): string | undefined {
  return gradeSubjectId(grade) ?? subjects.find((subject) => subject.name === gradeSubjectName(grade))?.id;
}

function gradeSubjectLabel(grade: StudentSubjectGrade, subjects: SubjectOption[]): string {
  return (
    gradeSubjectName(grade) ??
    subjects.find((option) => option.id === gradeSubjectId(grade))?.name ??
    gradeSubjectId(grade) ??
    '—'
  );
}

function normalizeSubjects(raw: unknown): SubjectOption[] {
  let value = raw;
  for (let i = 0; i < 3; i++) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const obj = value as Record<string, unknown>;
      if ('json' in obj) value = obj.json;
      else if ('data' in obj) value = obj.data;
      else if ('subjects' in obj) value = obj.subjects;
      else if ('items' in obj) value = obj.items;
      else if ('results' in obj) value = obj.results;
      else break;
    }
  }
  if (Array.isArray(value) && Array.isArray(value[0])) value = value[0];
  return Array.isArray(value)
    ? value.map((subject) => {
      if (typeof subject === 'string') return { id: subject.trim(), name: subject.trim() };
      if (!subject || typeof subject !== 'object') return null;
      const record = subject as Record<string, unknown>;
      const id = typeof record.id === 'string' ? record.id :
        typeof record.subjectId === 'string' ? record.subjectId : '';
      for (const key of ['subject', 'name', 'subjectName', 'title', 'label', 'value']) {
        if (typeof record[key] === 'string' && (record[key] as string).trim()) {
          const name = (record[key] as string).trim();
          return id ? { id, name } : null;
        }
      }
      return null;
    }).filter((subject): subject is SubjectOption => subject !== null)
      .filter((subject, index, all) => all.findIndex((item) => item.id === subject.id) === index)
      .sort((a, b) => a.name.localeCompare(b.name))
    : [];
}

// ---- helpers ----------------------------------------------------------------

function formatValue(value: unknown) {
  if (value === null || value === undefined || value === '') {
    return <Blank />;
  }
  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }
  return String(value);
}

function formatDate(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

/** Accepts 1, "1", "Term 1" and any non-numeric label without inventing "Term ...". */
function formatTerm(term: number | string): string {
  const value = String(term ?? '').trim();
  if (/^[123]$/.test(value) || /^Term\s+[123]$/i.test(value)) {
    return `Term ${value.replace(/^Term\s+/i, '')}`;
  }
  return value || 'Term not specified';
}

const TERM_ORDER = ['Term 1', 'Term 2', 'Term 3'];

interface GradeMatrixCell {
  grade: StudentSubjectGrade;
  subject: string;
}

interface GradeMatrixRow {
  key: string;
  label: string;
  cells: Record<string, GradeMatrixCell>;
}

interface GradeMatrix {
  year: number;
  terms: string[];
  rows: GradeMatrixRow[];
}

/** Groups grades into one subject × term matrix per academic year. */
function buildGradeMatrices(grades: StudentSubjectGrade[], subjects: SubjectOption[]): GradeMatrix[] {
  const rowsByYear = new Map<number, Map<string, GradeMatrixRow>>();
  const termsByYear = new Map<number, Set<string>>();

  for (const grade of grades) {
    const year = grade.academicYear ?? grade.year ?? 0;
    const term = formatTerm(grade.term);
    const label = gradeSubjectLabel(grade, subjects);
    const key = (gradeSubjectIdFor(grade, subjects) ?? label).toLowerCase();

    let rows = rowsByYear.get(year);
    if (!rows) {
      rows = new Map();
      rowsByYear.set(year, rows);
    }
    let row = rows.get(key);
    if (!row) {
      row = { key, label, cells: {} };
      rows.set(key, row);
    }
    row.cells[term] = { grade, subject: label };

    let terms = termsByYear.get(year);
    if (!terms) {
      terms = new Set();
      termsByYear.set(year, terms);
    }
    terms.add(term);
  }

  const termRank = (term: string) => {
    const index = TERM_ORDER.indexOf(term);
    return index === -1 ? TERM_ORDER.length : index;
  };

  return [...rowsByYear.entries()]
    .map(([year, rows]) => ({
      year,
      terms: [...(termsByYear.get(year) ?? [])].sort(
        (a, b) => termRank(a) - termRank(b) || a.localeCompare(b),
      ),
      rows: [...rows.values()].sort((a, b) => a.label.localeCompare(b.label)),
    }))
    .sort((a, b) => b.year - a.year);
}

// "one" -> "Cohort One", "weekend" -> "Weekend Cohort"
function formatCohort(cohort: unknown) {
  const value = String(cohort ?? '').trim().toLowerCase();
  if (!value) return null;
  if (value === 'weekend' || value === 'cohort weekend') return 'Weekend Cohort';
  const label = value
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  return label.startsWith('Cohort') ? label : `Cohort ${label}`;
}

function formatCampType(type: unknown) {
  const value = String(type ?? '').trim().toLowerCase();
  if (value === 'ssc') return 'STEM Summer Camp';
  if (value === 'dsc') return 'December STEM Camp';
  return value ? value.toUpperCase() : 'STEM Camp';
}

// function toConsentChoice(value: boolean | null | undefined): ConsentChoice {
//   if (value === true) return 'yes';
//   if (value === false) return 'no';
//   return 'unknown';
// }

// function fromConsentChoice(choice: ConsentChoice): boolean | null {
//   if (choice === 'yes') return true;
//   if (choice === 'no') return false;
//   return null;
// }

// function consentLabel(value: boolean | null | undefined) {
//   if (value === true) return 'Recorded';
//   if (value === false) return 'Not given';
//   return 'Not recorded';
// }

/**
 * Turns whatever the schools query returns into a clean School[].
 * The /schools endpoint responds with `{ json: [School[], count] }`, and depending on
 * how the request layer unwraps it, `data` may be the envelope, the `[School[], count]`
 * tuple, or the plain array. Anything without a string id is dropped so the dropdown
 * can never render blank options.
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

/**
 * Works out which school id a saved record points at, so the edit form can preselect it.
 * Tries `schoolId`, then a nested `school.id`, then matches `schoolName` against the school list.
 */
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

  if (Array.isArray(value) && Array.isArray(value[0])) value = value[0];

  return Array.isArray(value)
    ? (value as Track[]).filter((track) => track && Number.isFinite(track.id) && typeof track.track === 'string')
    : [];
}

function resolveSchoolId(raw: Record<string, unknown>, schools: School[]): string {
  if (typeof raw.schoolId === 'string' && raw.schoolId) return raw.schoolId;

  const nested = raw.school;
  if (nested && typeof nested === 'object') {
    const nestedId = (nested as { id?: unknown }).id;
    if (typeof nestedId === 'string' && nestedId) return nestedId;
  }

  const name =
    typeof raw.schoolName === 'string'
      ? raw.schoolName
      : typeof nested === 'string'
        ? nested
        : null;
  if (name) {
    const match = schools.find((s) => s.school === name);
    if (match) return match.id;
  }

  return '';
}


function getProgramBadgeClass(program: string) {
  switch (program) {
    case 'ASCG':
      return 'bg-vf-blue/15 text-vf-blue border-vf-blue/30';
    case 'CBC':
      return 'bg-vf-purple/15 text-vf-purple border-vf-purple/30';
    case 'SC':
      return 'bg-vf-green/15 text-vf-green border-vf-green/30';
    default:
      return 'bg-paper text-ink border-line';
  }
}

function extractParticipations(student: Student): ParticipationRecord[] {
  const records: ParticipationRecord[] = [];

  for (const p of student.ascgParticipation ?? []) {
    records.push({
      id: `ascg-${p.id}`,
      entityId: p.id,
      program: 'ASCG',
      year: p.year,
      detail: [p.type || 'After-School STEM Club', p.class ? `Class ${p.class}` : null]
        .filter(Boolean)
        .join(' · '),
      venue: p.schoolName || null,
      source: 'ascg',
      raw: p as unknown as Record<string, unknown>,
    });
  }

  for (const p of student.cbcParticipation ?? []) {
    records.push({
      id: `cbc-${p.id}`,
      entityId: p.id,
      program: 'CBC',
      year: p.year,
      detail: [p.track || 'Track not specified', formatCohort(p.cohort)]
        .filter(Boolean)
        .join(' · '),
      venue: student.cbcProfile?.school || null,
      source: 'cbc',
      raw: p as unknown as Record<string, unknown>,
    });
  }

  for (const p of student.scParticipation ?? []) {
    records.push({
      id: `sc-${p.id}`,
      entityId: p.id,
      program: 'SC',
      year: p.year,
      detail: [formatCampType(p.type), p.theme || null].filter(Boolean).join(' · '),
      venue: null,
      source: 'sc',
      raw: p as unknown as Record<string, unknown>,
    });
  }

  const yearOf = (y: number | string) => {
    const n = Number(y);
    return Number.isFinite(n) ? n : 0;
  };
  return records.sort((a, b) => yearOf(b.year) - yearOf(a.year));
}

// ---- small components -------------------------------------------------------

function InfoTable({
  rows,
  emptyMessage = 'No information recorded.',
}: {
  rows: { label: string; value: unknown }[];
  emptyMessage?: string;
}) {
  if (!rows.length) {
    return <p className="py-5 text-[13px] text-muted">{emptyMessage}</p>;
  }

  return (
    <TableWrap>
      <Table>
        <thead>
          <tr>
            <Th className="w-1/3">Field</Th>
            <Th>Value</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <Tr key={row.label}>
              <Td>
                <strong className="text-ink-2">{row.label}</strong>
              </Td>
              <Td>{formatValue(row.value)}</Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    </TableWrap>
  );
}

function SectionAction({
  label,
  onClick,
  disabled = false,
  title,
  ariaLabel,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={disabled ? title : undefined}
      aria-label={ariaLabel}
      className="rounded-[7px] border border-line-2 bg-card px-3 py-1.5 text-[12px] font-semibold text-vf-blue hover:bg-paper disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-card"
    >
      {label}
    </button>
  );
}

const sectionFields: Record<SectionEditorType, FormField[]> = {
  'ascg-profile': [
    { name: 'schoolId', label: 'School', type: 'school' },
    { name: 'fatherFirstName', label: 'Father first name' },
    { name: 'fatherLastName', label: 'Father last name' },
    { name: 'fatherPhone', label: 'Father phone', type: 'tel' },
    { name: 'fatherEducation', label: 'Father education' },
    { name: 'motherFirstName', label: 'Mother first name' },
    { name: 'motherLastName', label: 'Mother last name' },
    { name: 'motherPhone', label: 'Mother phone', type: 'tel' },
    { name: 'motherEducation', label: 'Mother education' },
    { name: 'numberOfBrothers', label: 'Number of brothers', type: 'number' },
    { name: 'numberOfSisters', label: 'Number of sisters', type: 'number' },
    { name: 'positionInFamily', label: 'Position in family' },
    { name: 'specialization', label: 'Specialization' },
    { name: 'favouriteSubject', label: 'Favourite subject' },
    { name: 'mostDifficultSubject', label: 'Most difficult subject' },
    { name: 'careerChoice1', label: 'Career aspiration 1' },
    { name: 'careerChoice2', label: 'Career aspiration 2' },
    { name: 'parentalConsent', label: 'Parental consent', type: 'checkbox' },
    // { name: 'year', label: 'Year', type: 'number' },
  ],
  'cbc-profile': [
    { name: 'school', label: 'School' },
    {
      name: 'priorTechEducation',
      label: 'Prior technology education',
      options: [
        { value: PriorTechEducation.NONE, label: 'None' },
        { value: PriorTechEducation.SELF_TAUGHT, label: 'Self-taught' },
        { value: PriorTechEducation.ONLINE_COURSE, label: 'Online course' },
        { value: PriorTechEducation.BOOTCAMP, label: 'Bootcamp' },
        { value: PriorTechEducation.FORMAL_EDUCATION, label: 'Formal education' },
        { value: PriorTechEducation.OTHER, label: 'Other' },
      ],
    },
    {
      name: 'priorTechExperience',
      label: 'Prior technology experience',
      options: [
        { value: PriorTechExperience.NONE, label: 'None' },
        { value: PriorTechExperience.LESS_THAN_1_YEAR, label: 'Less than 1 year' },
        { value: PriorTechExperience.ONE_TO_TWO_YEARS, label: '1 to 2 years' },
        { value: PriorTechExperience.TWO_TO_THREE_YEARS, label: '2 to 3 years' },
        { value: PriorTechExperience.THREE_PLUS_YEARS, label: '3 or more years' },
      ],
    },
    { name: 'completedProgram', label: 'Completed programme', type: 'checkbox' },
    {
      name: 'outcomeAt6Months',
      label: 'Outcome at 6 months',
      options: [
        { value: CbcOutcome.EMPLOYED_FULL_TIME, label: 'Employed full-time' },
        { value: CbcOutcome.EMPLOYED_PART_TIME, label: 'Employed part-time' },
        { value: CbcOutcome.FREELANCE, label: 'Freelance' },
        { value: CbcOutcome.INTERNSHIP, label: 'Internship' },
        { value: CbcOutcome.SELF_EMPLOYED, label: 'Self-employed' },
        { value: CbcOutcome.FURTHER_EDUCATION, label: 'Further education' },
        { value: CbcOutcome.UNEMPLOYED, label: 'Unemployed' },
        { value: CbcOutcome.OTHER, label: 'Other' },
        { value: CbcOutcome.UNKNOWN, label: 'Unknown' },
      ],
    },
    {
      name: 'outcomeAt12Months',
      label: 'Outcome at 12 months',
      options: [
        { value: CbcOutcome.EMPLOYED_FULL_TIME, label: 'Employed full-time' },
        { value: CbcOutcome.EMPLOYED_PART_TIME, label: 'Employed part-time' },
        { value: CbcOutcome.FREELANCE, label: 'Freelance' },
        { value: CbcOutcome.INTERNSHIP, label: 'Internship' },
        { value: CbcOutcome.SELF_EMPLOYED, label: 'Self-employed' },
        { value: CbcOutcome.FURTHER_EDUCATION, label: 'Further education' },
        { value: CbcOutcome.UNEMPLOYED, label: 'Unemployed' },
        { value: CbcOutcome.OTHER, label: 'Other' },
        { value: CbcOutcome.UNKNOWN, label: 'Unknown' },
      ],
    },
    { name: 'roleTitle', label: 'Current role title' },
    { name: 'company', label: 'Company or employer' },
    { name: 'industry', label: 'Industry' },
    {
      name: 'techEngagementLevel',
      label: 'Technology engagement level',
      options: [
        { value: TechEngagement.FULLY_ENGAGED, label: 'Fully engaged' },
        { value: TechEngagement.PARTIALLY_ENGAGED, label: 'Partially engaged' },
        { value: TechEngagement.NOT_ENGAGED, label: 'Not engaged' },
        { value: TechEngagement.UNKNOWN, label: 'Unknown' },
      ],
    },
  ],
  'ascg-participation': [
    { name: 'schoolId', label: 'School', type: 'school' },
    { name: 'class', label: 'Class' },
    { name: 'examCode', label: 'Exam code' },
    { name: 'year', label: 'Year', type: 'number' },
  ],
  'cbc-participation': [
    { name: 'trackId', label: 'Track', type: 'track' },
    {
      name: 'cohort',
      label: 'Cohort',
      options: [
        { value: 'one', label: 'Cohort One' },
        { value: 'two', label: 'Cohort Two' },
        { value: 'weekend', label: 'Weekend Cohort' },
      ],
    },
    { name: 'year', label: 'Year', type: 'number' },
  ],
  'sc-participation': [
    { name: 'school', label: 'School' },
    { name: 'type', label: 'Camp', options: ['ssc', 'dsc'] },
    { name: 'year', label: 'Year', type: 'number' },
  ],
};

const editorTitles: Record<SectionEditorType, string> = {
  'ascg-profile': 'ASCG profile',
  'cbc-profile': 'CBC profile',
  'ascg-participation': 'ASCG enrolment',
  'cbc-participation': 'CBC enrolment',
  'sc-participation': 'STEM Camps enrolment',
};

function ModalShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = useId();

  // Keep the latest onClose in a ref so the key listener is attached once,
  // not torn down and re-added on every parent render.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onCloseRef.current();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-170 flex-col overflow-hidden rounded-card border border-line bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id={titleId} className="text-[16px] font-semibold text-ink">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-paper hover:text-ink"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ModalFooter({
  onCancel,
  saving,
  submitLabel = 'Save changes',
}: {
  onCancel: () => void;
  saving: boolean;
  submitLabel?: string;
}) {
  return (
    <div className="flex justify-end gap-2 border-t border-line bg-paper px-5 py-3">
      <button
        type="button"
        onClick={onCancel}
        disabled={saving}
        className="rounded-[7px] border border-line-2 bg-card px-3.5 py-2 text-[12px] font-semibold text-ink"
      >
        Cancel
      </button>
      <button
        type="submit"
        disabled={saving}
        className="rounded-[7px] bg-vf-blue px-4 py-2 text-[12px] font-semibold text-white disabled:opacity-60"
      >
        {saving ? 'Saving…' : submitLabel}
      </button>
    </div>
  );
}

// ---- modals -----------------------------------------------------------------

function StudentInformationModal({
  student,
  onClose,
}: {
  student: Student;
  /** `saved` is true only after a successful save. */
  onClose: (saved: boolean) => void;
}) {
  const updateMutation = useUpdateStudent();
  const [error, setError] = useState<string | null>(null);

  const [initial] = useState(() => ({
    firstName: student.firstName ?? '',
    lastName: student.lastName ?? '',
    dateOfBirth: student.dateOfBirth ?? '',
    email: student.email ?? '',
    phone: student.phone ?? '',
    address: student.address ?? '',
    country: student.country ?? '',
    yearJoined: student.yearJoined?.toString() ?? '',
  }));
  const [form, setForm] = useState(initial);

  const dirty = JSON.stringify(form) !== JSON.stringify(initial);

  function change(field: keyof typeof form, value: string) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  function requestClose() {
    if (updateMutation.isPending) return;
    if (dirty && !window.confirm('Discard your changes?')) return;
    onClose(false);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!form.firstName.trim() || !form.lastName.trim()) {
      setError('Enter a first name and a last name.');
      return;
    }
    if (form.dateOfBirth && new Date(form.dateOfBirth) > new Date()) {
      setError('Date of birth cannot be in the future.');
      return;
    }

    try {
      await updateMutation.mutateAsync({
        id: student.id,
        payload: {
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          dateOfBirth: form.dateOfBirth || null,
          email: form.email.trim() || null,
          phone: form.phone.trim() || null,
          address: form.address.trim() || null,
          country: form.country.trim() || null,
          yearJoined: form.yearJoined ? Number(form.yearJoined) : null,
          // null means "not recorded". Confirm the API accepts null here.
        },
      });

      onClose(true);
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'The changes could not be saved. Try again.',
      );
    }
  }

  const fields = [
    { name: 'firstName', label: 'First name', type: 'text', required: true },
    { name: 'lastName', label: 'Last name', type: 'text', required: true },
    { name: 'dateOfBirth', label: 'Date of birth', type: 'date', required: false },
    { name: 'email', label: 'Email address', type: 'email', required: false },
    { name: 'phone', label: 'Phone number', type: 'tel', required: false },
    { name: 'country', label: 'Country', type: 'text', required: false },
    { name: 'yearJoined', label: 'Year joined', type: 'number', required: false },
    { name: 'address', label: 'Home address', type: 'text', required: false },
  ] as const;

  return (
    <ModalShell title="Edit student details" onClose={requestClose}>
      <form onSubmit={submit}>
        <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
          {fields.map((field) => (
            <label key={field.name} className="block">
              <span className="mb-1 block text-[12px] font-semibold text-ink-2">
                {field.label}
                {field.required ? ' *' : ''}
              </span>
              <input
                type={field.type}
                value={form[field.name]}
                required={field.required}
                max={field.type === 'date' ? new Date().toISOString().slice(0, 10) : undefined}
                onChange={(e) => change(field.name, e.target.value)}
                className={inputClass}
              />
            </label>
          ))}

          {/* <label className="col-span-full block">
            <span className="mb-1 block text-[12px] font-semibold text-ink-2">
              Data protection consent (NDPA)
            </span>
            <select
              value={form.consent}
              onChange={(e) => change('consent', e.target.value)}
              className={inputClass}
            >
              <option value="unknown">Not recorded</option>
              <option value="yes">Recorded</option>
              <option value="no">Not given</option>
            </select>
          </label> */}
        </div>

        {error && (
          <div className="px-5 pb-3">
            <Notice variant="err" title="Changes not saved">
              <p>{error}</p>
            </Notice>
          </div>
        )}

        <ModalFooter onCancel={requestClose} saving={updateMutation.isPending} />
      </form>
    </ModalShell>
  );
}

function SectionFormModal({
  type,
  student,
  record,
  schools,
  tracks,
  onClose,
}: {
  type: SectionEditorType;
  student: Student;
  record?: ParticipationRecord;
  schools: School[];
  tracks: Track[];
  /** `saved` is true only after a successful save. */
  onClose: (saved: boolean) => void;
}) {
  const fields = sectionFields[type];
  const [error, setError] = useState<string | null>(null);
  const saveSection = useSaveStudentSection();

  const existingValues: Record<string, unknown> = (() => {
    switch (type) {
      case 'ascg-profile': {
        const profile = student.ascgProfile
          ? ({ ...student.ascgProfile } as Record<string, unknown>)
          : {};
        return { ...profile, schoolId: resolveSchoolId(profile, schools) };
      }
      case 'cbc-profile':
        return student.cbcProfile ? { ...student.cbcProfile } : {};
      case 'ascg-participation': {
        const raw = record?.raw ?? {};
        return { ...raw, schoolId: resolveSchoolId(raw, schools) };
      }
      default:
        return record?.raw ?? {};
    }
  })();

  const recordId =
    type === 'ascg-profile'
      ? student.ascgProfile?.id
      : type === 'cbc-profile'
        ? student.cbcProfile?.id
        : record?.entityId;
  const isEditing = recordId !== undefined;

  const [form, setForm] = useState<Record<string, string | boolean>>(() =>
    Object.fromEntries(
      fields.map((field) => {
        const value = existingValues[field.name];
        return [
          field.name,
          field.type === 'checkbox'
            ? Boolean(value)
            : value === null || value === undefined
              ? ''
              : String(value),
        ];
      }),
    ),
  );

  function setField(name: string, value: string | boolean) {
    setForm((previous) => ({ ...previous, [name]: value }));
  }

  const optionalString = (name: string) => {
    const value = form[name];
    return typeof value === 'string' && value.trim() ? value.trim() : null;
  };
  const optionalNumber = (name: string) => {
    const value = optionalString(name);
    if (value === null) return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  };
  const requiredYear = () => {
    const year = optionalNumber('year');
    return year !== null && Number.isInteger(year) && year > 0 ? year : null;
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const year = requiredYear();
    if (
      (type === 'ascg-participation' && !optionalString('schoolId')) ||
      ((type === 'ascg-participation' || type === 'cbc-participation' || type === 'sc-participation') &&
        year === null)
    ) {
      setError(
        type === 'ascg-participation'
          ? 'Select a school and enter a valid year.'
          : 'Enter a valid year.',
      );
      return;
    }

    if (
      type === 'cbc-participation' &&
      (!optionalString('trackId') || !optionalString('cohort'))
    ) {
      setError('Select a track and cohort before saving the CBC enrolment.');
      return;
    }

    try {
      switch (type) {
        case 'ascg-profile': {
          const payload: AscgProfilePayload = {
            schoolId: optionalString('schoolId'),
            fatherFirstName: optionalString('fatherFirstName'),
            fatherLastName: optionalString('fatherLastName'),
            fatherPhone: optionalString('fatherPhone'),
            fatherEducation: optionalString('fatherEducation'),
            motherFirstName: optionalString('motherFirstName'),
            motherLastName: optionalString('motherLastName'),
            motherPhone: optionalString('motherPhone'),
            motherEducation: optionalString('motherEducation'),
            numberOfBrothers: optionalString('numberOfBrothers'),
            numberOfSisters: optionalString('numberOfSisters'),
            positionInFamily: optionalString('positionInFamily'),
            specialization: optionalString('specialization'),
            favouriteSubject: optionalString('favouriteSubject'),
            mostDifficultSubject: optionalString('mostDifficultSubject'),
            careerChoice1: optionalString('careerChoice1'),
            careerChoice2: optionalString('careerChoice2'),
            parentalConsent: Boolean(form.parentalConsent),
          };
          await saveSection.mutateAsync({ type, studentId: student.id, recordId, payload });
          break;
        }
        case 'cbc-profile': {
          const payload: CbcProfilePayload = {
            priorTechEducation: optionalString('priorTechEducation') as PriorTechEducation | null,
            priorTechExperience: optionalString('priorTechExperience') as PriorTechExperience | null,
            completedProgram: Boolean(form.completedProgram),
            outcomeAt6Months: optionalString('outcomeAt6Months') as CbcOutcome | null,
            outcomeAt12Months: optionalString('outcomeAt12Months') as CbcOutcome | null,
            roleTitle: optionalString('roleTitle'),
            company: optionalString('company'),
            industry: optionalString('industry'),
            techEngagementLevel: optionalString('techEngagementLevel') as TechEngagement | null,
          };
          await saveSection.mutateAsync({ type, studentId: student.id, recordId, payload });
          break;
        }
        case 'ascg-participation': {
          const payload: AscgParticipationPayload = {
            schoolId: optionalString('schoolId')!,
            type: 'ASCG',
            class: optionalString('class'),
            examCode: optionalString('examCode'),
            year: year!,
          };
          await saveSection.mutateAsync({ type, studentId: student.id, recordId, payload });
          break;
        }
        case 'cbc-participation': {
          const selectedTrack = tracks.find((track) => String(track.id) === optionalString('trackId'));
          const payload: CbcParticipationPayload = {
            track: selectedTrack?.track ?? optionalString('track'),
            trackId: optionalString('trackId'),
            cohort: optionalString('cohort'),
            year: year!,
          };
          await saveSection.mutateAsync({ type, studentId: student.id, recordId, payload });
          break;
        }
        case 'sc-participation': {
          const payload: ScParticipationPayload = {
            school: optionalString('school'),
            type: optionalString('type'),
            year: year!,
          };
          await saveSection.mutateAsync({ type, studentId: student.id, recordId, payload });
          break;
        }
      }
      onClose(true);
    } catch (err) {
      setError(
        err instanceof Error && err.message ? err.message : 'The changes could not be saved. Try again.',
      );
    }
  }

  const title = `${isEditing ? 'Edit' : 'Add'} ${editorTitles[type]}`;
  const needsSchools = fields.some((f) => f.type === 'school');

  return (
    <ModalShell title={title} onClose={() => onClose(false)}>
      <form onSubmit={submit}>
        <div className="max-h-[60vh] space-y-4 overflow-y-auto p-5">
          <p className="text-[12px] text-muted">
            Student: {student.firstName} {student.lastName}
          </p>

          {needsSchools && schools.length === 0 && (
            <Notice variant="warn" title="Schools unavailable">
              <p>The list of schools could not be loaded, so a school cannot be selected.</p>
            </Notice>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {fields.map((field) => {
              const current = String(form[field.name] ?? '');
              // A saved school that is not in the fetched list: keep it selectable so editing does not wipe it.
              const unlisted =
                field.type === 'school' &&
                current !== '' &&
                !schools.some((s) => s.id === current);

              return (
                <label
                  key={field.name}
                  className={`block ${field.type === 'checkbox' ? 'sm:col-span-2' : ''}`}
                >
                  {field.type === 'checkbox' ? (
                    <span className="flex items-center gap-2 text-[13px] font-medium text-ink">
                      <input
                        type="checkbox"
                        checked={Boolean(form[field.name])}
                        onChange={(e) => setField(field.name, e.target.checked)}
                      />
                      {field.label}
                    </span>
                  ) : field.type === 'school' ? (
                    <>
                      <span className="mb-1 block text-[12px] font-semibold text-ink-2">
                        {field.label}
                      </span>
                      <select
                        value={current}
                        required
                        onChange={(e) => setField(field.name, e.target.value)}
                        className={inputClass}
                      >
                        <option value="">Select a school</option>
                        {unlisted && (
                          <option value={current}>Unlisted school (ID {current})</option>
                        )}
                        {schools.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.school}
                          </option>
                        ))}
                      </select>
                    </>
                  ) : field.type === 'track' ? (
                    <>
                      <span className="mb-1 block text-[12px] font-semibold text-ink-2">
                        {field.label}
                      </span>
                      <select
                        value={current}
                        required
                        onChange={(e) => setField(field.name, e.target.value)}
                        className={inputClass}
                      >
                        <option value="">Select a track</option>
                        {tracks.map((track) => (
                          <option key={track.id} value={String(track.id)}>
                            {track.track}
                          </option>
                        ))}
                      </select>
                      {tracks.length === 0 && (
                        <p className="mt-1 text-[11px] text-muted">Tracks could not be loaded.</p>
                      )}
                    </>
                  ) : field.options ? (
                    <>
                      <span className="mb-1 block text-[12px] font-semibold text-ink-2">
                        {field.label}
                      </span>
                      <select
                        value={current}
                        onChange={(e) => setField(field.name, e.target.value)}
                        className={inputClass}
                      >
                        <option value="">Not recorded</option>
                        {field.options.map((option) => {
                          const value = typeof option === 'string' ? option : option.value;
                          const label = typeof option === 'string' ? option : option.label;
                          return (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          );
                        })}
                      </select>
                    </>
                  ) : (
                    <>
                      <span className="mb-1 block text-[12px] font-semibold text-ink-2">
                        {field.label}
                      </span>
                      <input
                        type={field.type ?? 'text'}
                        value={current}
                        placeholder={field.placeholder}
                        onChange={(e) => setField(field.name, e.target.value)}
                        className={inputClass}
                      />
                    </>
                  )}
                </label>
              );
            })}
          </div>

          {error && (
            <Notice variant="err" title="Changes not saved">
              <p>{error}</p>
            </Notice>
          )}
        </div>

        <ModalFooter
          onCancel={() => onClose(false)}
          saving={saveSection.isPending}
          submitLabel={isEditing ? 'Save changes' : 'Add record'}
        />
      </form>
    </ModalShell>
  );
}

// ---- delete confirmation ----------------------------------------------------

type DeletableSectionType =
  | 'ascg-profile'
  | 'cbc-profile'
  | 'ascg-participation'
  | 'cbc-participation'
  | 'sc-participation';

interface DeleteRequest {
  kind: 'student' | 'section' | 'grade' | 'term-grades';
  title: string;
  description: string;
  sectionType?: DeletableSectionType;
  recordId?: string | number;
  gradeIds?: Array<string | number>;
  termLabel?: string;
}

function DeleteConfirmationModal({
  request,
  pending,
  error,
  onCancel,
  onConfirm,
}: {
  request: DeleteRequest;
  pending: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const titleId = useId();

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !pending) onCancel();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel, pending]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-60 flex items-center justify-center bg-black/60 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !pending) onCancel();
      }}
    >
      <div className="w-full max-w-md rounded-card border border-line bg-card shadow-xl">
        <div className="border-b border-line px-5 py-4">
          <h2 id={titleId} className="text-[16px] font-semibold text-ink">
            {request.title}
          </h2>
        </div>
        <div className="px-5 py-5">
          <p className="text-[13px] leading-6 text-ink-2">{request.description}</p>
          {error && (
            <div className="mt-4">
              <Notice variant="err" title="Delete failed">
                <p>{error}</p>
              </Notice>
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-line bg-paper px-5 py-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={pending}
            className="rounded-[7px] border border-line-2 bg-card px-3.5 py-2 text-[12px] font-semibold text-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={pending}
            className="rounded-[7px] bg-vf-red px-4 py-2 text-[12px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---- page -------------------------------------------------------------------

export function StudentPage({ studentId: explicitId }: { studentId?: string }) {
  const { studentId: pathId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const session = useSession();
  const id = explicitId ?? pathId ?? '';

  // Remember where the user came from so the Back button returns
  // to the exact page (and filters) they were on. Falls back to the
  // register for direct visits / refreshes.
  const returnTo =
    location.state?.from ?? { pathname: '/register', search: '' };
  const backToRegister = returnTo.pathname === '/register';

  const schools = useSchools();
  const tracks = useTracks();

  const query = useQuery({
    ...queryOptionFactories.student(id),
    enabled: Boolean(id),
  });

  // Memoised so the options array keeps the same identity between renders.
  // Must stay above the early returns below (hooks cannot be called conditionally).
  const schoolOptions = useMemo(() => normalizeSchools(schools.data), [schools.data]);
  const trackOptions = useMemo(() => normalizeTracks(tracks.data), [tracks.data]);
  const hasAscgParticipation = ((query.data as Student | undefined)?.ascgParticipation?.length ?? 0) > 0;
  const subjectQuery = useQuery({
    ...queryOptionFactories.subjects(),
    enabled: hasAscgParticipation,
  });
  const subjectsList = useMemo(() => normalizeSubjects(subjectQuery.data), [subjectQuery.data]);
  const canManageGrades = session.data?.role !== 'user_admin' && session.data?.role !== undefined;
  const canEditGrades =
    hasAscgParticipation &&
    canManageGrades &&
    !subjectQuery.isLoading &&
    !subjectQuery.isError &&
    subjectsList.length > 0;

  const [editor, setEditor] = useState<{
    type: EditorType;
    record?: ParticipationRecord;
  } | null>(null);
  const [gradeBatchOpen, setGradeBatchOpen] = useState(false);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const [gradeBatchSaving, setGradeBatchSaving] = useState(false);
  const [gradeResults, setGradeResults] = useState<Record<string, { ok: boolean; message: string }>>({});
  const [gradeForm, setGradeForm] = useState<GradeFormState>({ year: '', term: '', values: {}, baseline: {} });

  const deleteStudent = useDeleteStudent();
  const deleteSection = useDeleteStudentSection();
  const saveGrade = useSaveStudentGrade();
  const deleteGrade = useDeleteStudentGrade();
  const [deleteRequest, setDeleteRequest] = useState<DeleteRequest | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const eyebrow = <Eyebrow>Records · restricted to key staff</Eyebrow>;

  if (!id) {
    return (
      <>
        {eyebrow}
        <PageTitle>Student details</PageTitle>
        <Notice variant="err" title="Missing student ID">
          <p>This page needs a valid student ID in the URL.</p>
        </Notice>
      </>
    );
  }

  if (query.isLoading || schools.isLoading) {
    return (
      <>
        {eyebrow}
        <PageTitle>Student details</PageTitle>
        <div role="status" className="mt-6 flex items-center gap-3 text-muted">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-vf-blue border-t-transparent" />
          <span>Loading student record…</span>
        </div>
      </>
    );
  }

  if (query.isError || !query.data) {
    return (
      <>
        {eyebrow}
        <PageTitle>Student details</PageTitle>
        <Notice variant="err" title="Student record unavailable">
          <p>
            {query.error instanceof Error && query.error.message
              ? query.error.message
              : 'The student could not be found.'}
          </p>
        </Notice>
        <button
          type="button"
          onClick={() => navigate(returnTo)}
          className="mt-4 rounded-[7px] border border-line-2 bg-card px-3 py-2 text-[12px] font-semibold text-ink"
        >
          {backToRegister ? '← Back to register' : '← Back'}
        </button>
      </>
    );
  }

  if (schools.isError) {
    return (
      <>
        {eyebrow}
        <PageTitle>Student details</PageTitle>
        <Notice variant="err" title="Schools unavailable">
          <p>
            {schools.error instanceof Error && schools.error.message
              ? schools.error.message
              : 'The list of schools could not be loaded.'}
          </p>
          <button
            type="button"
            onClick={() => {
              schools.refetch();
              queryClient.invalidateQueries({ queryKey: queryKeys.schools });
            }}
            className="mt-4 rounded-[7px] border border-line-2 bg-card px-3 py-2 text-[12px] font-semibold text-ink"
          >
            Retry
          </button>
        </Notice>
        <button
          type="button"
          onClick={() => navigate(returnTo)}
          className="mt-4 rounded-[7px] border border-line-2 bg-card px-3 py-2 text-[12px] font-semibold text-ink"
        >
          {backToRegister ? '← Back to register' : '← Back'}
        </button>
      </>
    );
  }

  const student = query.data as Student;
  //const consent = (student.consent ?? null) as boolean | null;
  const displayName =
    [student.firstName, student.lastName].filter(Boolean).join(' ') ||
    `Student ${student.id}`;

  const isDateOfBirthMissing = student.dateOfBirthMissing === true;
  const calculatedAge =
    !isDateOfBirthMissing && student.dateOfBirth
      ? ageOf(student.dateOfBirth)
      : null;
  const hasAge = calculatedAge !== null && calculatedAge !== undefined;

  const participations = extractParticipations(student);
  const gradeMatrices = buildGradeMatrices(student.grades ?? [], subjectsList);
  const programmes = [
    ...new Set(participations.map((p) => (p.program === 'SC' ? 'STEM Camps' : p.program))),
  ];

  const personalInfo = [
    { label: 'First name', value: student.firstName },
    { label: 'Last name', value: student.lastName },
    {
      label: 'Date of birth',
      value: isDateOfBirthMissing ? 'DOB missing' : formatDate(student.dateOfBirth),
    },
    { label: 'Age', value: hasAge ? `${calculatedAge} years` : null },
    { label: 'Year joined', value: student.yearJoined },
    { label: 'Country', value: student.country },
    { label: 'Home address', value: student.address },
    { label: 'Email address', value: student.email },
    { label: 'Phone number', value: student.phone },
    // { label: 'Data protection consent (NDPA)', value: consentLabel(consent) },
  ];

  const ascg = student.ascgProfile;
  const cbc = student.cbcProfile;

  const familyInfo = ascg
    ? [
      {
        label: 'Father name',
        value: [ascg.fatherFirstName, ascg.fatherLastName].filter(Boolean).join(' '),
      },
      { label: 'Father phone', value: ascg.fatherPhone },
      { label: 'Father education', value: ascg.fatherEducation },
      {
        label: 'Mother name',
        value: [ascg.motherFirstName, ascg.motherLastName].filter(Boolean).join(' '),
      },
      { label: 'Mother phone', value: ascg.motherPhone },
      { label: 'Mother education', value: ascg.motherEducation },
      { label: 'Brothers', value: ascg.numberOfBrothers },
      { label: 'Sisters', value: ascg.numberOfSisters },
      { label: 'Position in family', value: ascg.positionInFamily },
      { label: 'Parental consent', value: ascg.parentalConsent },
    ]
    : [];

  const academicInfo = ascg
    ? [
      { label: 'Specialization', value: ascg.specialization },
      { label: 'Favourite subject', value: ascg.favouriteSubject },
      { label: 'Most difficult subject', value: ascg.mostDifficultSubject },
      { label: 'Career aspiration 1', value: ascg.careerChoice1 },
      { label: 'Career aspiration 2', value: ascg.careerChoice2 },
    ]
    : [];

  const cbcInfo = cbc
    ? [
      { label: 'School', value: cbc.school },
      { label: 'Completed programme', value: cbc.completedProgram },
      { label: 'Prior technology education', value: cbc.priorTechEducation },
      { label: 'Prior technology experience', value: cbc.priorTechExperience },
      { label: 'Technology engagement level', value: cbc.techEngagementLevel },
      { label: 'Outcome at 6 months', value: cbc.outcomeAt6Months },
      { label: 'Outcome at 12 months', value: cbc.outcomeAt12Months },
      { label: 'Current role title', value: cbc.roleTitle },
      { label: 'Company or employer', value: cbc.company },
      { label: 'Industry', value: cbc.industry },
    ]
    : [];

  const groupedParticipations = {
    ASCG: participations.filter((p) => p.program === 'ASCG'),
    CBC: participations.filter((p) => p.program === 'CBC'),
    SC: participations.filter((p) => p.program === 'SC'),
  };

  function openEditor(type: EditorType, record?: ParticipationRecord) {
    setEditor({ type, record });
  }

  function closeEditor(saved: boolean) {
    setEditor(null);
    if (saved) {
      queryClient.invalidateQueries({
        queryKey: queryOptionFactories.student(id).queryKey,
      });
    }
  }

  function existingGradeFor(year: number, term: string, subjectId: string): StudentSubjectGrade | undefined {
    return (student.grades ?? []).find(
      (grade) =>
        (grade.academicYear ?? grade.year) === year &&
        formatTerm(grade.term) === term &&
        gradeSubjectIdFor(grade, subjectsList) === subjectId,
    );
  }

  function gradesForTerm(year: string, term: string): Record<string, string> {
    if (!year || !term) return {};
    const selectedYear = Number(year);
    return Object.fromEntries((student.grades ?? [])
      .filter((grade) => (grade.academicYear ?? grade.year) === selectedYear && formatTerm(grade.term) === term)
      .map((grade) => {
        const subjectId = gradeSubjectIdFor(grade, subjectsList);
        return subjectId ? [subjectId, grade.grade] : ['', ''];
      })
      .filter(([subjectId]) => Boolean(subjectId)));
  }

  function gradeChanges(form: GradeFormState): GradeChange[] {
    const year = Number(form.year);
    if (!Number.isInteger(year) || year < 1900 || year > 9999 || !['Term 1', 'Term 2', 'Term 3'].includes(form.term)) {
      return [];
    }
    return subjectsList.flatMap((subject) => {
      const selected = form.values[subject.id] ?? '';
      const saved = form.baseline[subject.id] ?? '';
      if (selected === saved) return [];
      return [{
        subject,
        selectedGrade: selected ? (selected as LetterGrade) : null,
        existing: existingGradeFor(year, form.term, subject.id),
      }];
    });
  }

  const pendingGradeChanges = gradeBatchOpen ? gradeChanges(gradeForm).length : 0;

  function openGradeBatch(target?: { year: number; term: string }) {
    if (!canEditGrades) return;
    setGradeError(null);
    setGradeResults({});
    const year = String(target?.year ?? gradeMatrices[0]?.year ?? new Date().getFullYear());
    const term = target?.term ?? '';
    const baseline = gradesForTerm(year, term);
    setGradeForm({ year, term, values: { ...baseline }, baseline });
    setGradeBatchOpen(true);
  }

  function requestCloseGradeBatch() {
    if (gradeBatchSaving) return;
    if (gradeChanges(gradeForm).length > 0 && !window.confirm('Discard your unsaved grade changes?')) return;
    setGradeBatchOpen(false);
    setGradeError(null);
    setGradeResults({});
  }

  function changeGradeYearOrTerm(field: 'year' | 'term', value: string) {
    if (gradeBatchSaving) return;
    if (
      gradeChanges(gradeForm).length > 0 &&
      !window.confirm('Changing the academic year or term will discard your unsaved grade entries. Continue?')
    ) {
      // Force a re-render so the controlled year/term control reverts to the saved value.
      setGradeForm((current) => ({ ...current }));
      return;
    }
    const next = { ...gradeForm, [field]: value };
    const baseline = gradesForTerm(next.year, next.term);
    setGradeForm({ ...next, values: { ...baseline }, baseline });
    setGradeResults({});
    setGradeError(null);
  }

  async function submitGradeBatch(event: FormEvent) {
    event.preventDefault();
    setGradeError(null);
    const year = Number(gradeForm.year);
    if (!Number.isInteger(year) || year < 1900 || year > 9999 || !['Term 1', 'Term 2', 'Term 3'].includes(gradeForm.term)) {
      setGradeError('Enter a valid academic year and term.');
      return;
    }
    const entries = gradeChanges(gradeForm);
    if (entries.length === 0) {
      setGradeError('Choose at least one grade that is new, changed, or cleared.');
      return;
    }

    setGradeBatchSaving(true);
    setGradeResults({});
    try {
      const results = await Promise.all(entries.map(async ({ subject, selectedGrade, existing }) => {
        try {
          if (selectedGrade === null) {
            if (!existing) return [subject.id, { ok: false, message: 'No saved grade to delete.' }] as const;
            await deleteGrade.mutateAsync({ studentId: student.id, id: existing.id });
            return [subject.id, { ok: true, message: 'Deleted' }] as const;
          }
          const payload = { academicYear: year, subjectId: subject.id, term: gradeForm.term as 'Term 1' | 'Term 2' | 'Term 3', grade: selectedGrade };
          await saveGrade.mutateAsync({
            studentId: student.id,
            id: existing?.id,
            payload: existing ? payload : { studentId: student.id, ...payload },
          });
          return [subject.id, { ok: true, message: 'Saved' }] as const;
        } catch (err) {
          return [subject.id, { ok: false, message: err instanceof Error && err.message ? err.message : 'Could not save this grade.' }] as const;
        }
      }));
      setGradeResults(Object.fromEntries(results));
      setGradeForm((current) => {
        const baseline = { ...current.baseline };
        for (const [subjectId, result] of results) {
          if (result.ok) baseline[subjectId] = current.values[subjectId] ?? '';
        }
        return { ...current, baseline };
      });
      await queryClient.invalidateQueries({ queryKey: queryOptionFactories.student(student.id).queryKey });
      if (results.every(([, result]) => result.ok)) {
        setGradeBatchOpen(false);
        setGradeResults({});
        setGradeError(null);
      }
    } finally {
      setGradeBatchSaving(false);
    }
  }

  const programmeLabels = { ASCG: 'ASCG', CBC: 'CBC', SC: 'STEM Camps' } as const;


  function openDelete(request: DeleteRequest) {
    setDeleteError(null);
    if (request.kind === 'grade' || request.kind === 'term-grades') setGradeError(null);
    setDeleteRequest(request);
  }

  function closeDeleteConfirmation() {
    if (deleteStudent.isPending || deleteSection.isPending || deleteGrade.isPending) return;
    setDeleteRequest(null);
    setDeleteError(null);
  }

  async function confirmDelete() {
    if (!deleteRequest) return;
    setDeleteError(null);

    try {
      if (deleteRequest.kind === 'student') {
        await deleteStudent.mutateAsync(student.id);
        setDeleteRequest(null);
        navigate(returnTo);
        return;
      }

      if (deleteRequest.kind === 'grade') {
        if (deleteRequest.recordId === undefined) {
          throw new Error('The grade to delete is unavailable.');
        }
        await deleteGrade.mutateAsync({ studentId: student.id, id: deleteRequest.recordId });
        setGradeError(null);
        setDeleteRequest(null);
        return;
      }

      if (deleteRequest.kind === 'term-grades') {
        const ids = deleteRequest.gradeIds ?? [];
        if (ids.length === 0) {
          throw new Error('There are no grades to delete for this term.');
        }
        const results = await Promise.allSettled(
          ids.map((id) => deleteGrade.mutateAsync({ studentId: student.id, id })),
        );
        const failedIds = ids.filter((_, index) => results[index]?.status === 'rejected');
        if (failedIds.length > 0) {
          setDeleteRequest({
            ...deleteRequest,
            gradeIds: failedIds,
            description: `This will permanently delete the remaining ${failedIds.length} ${failedIds.length === 1 ? 'grade' : 'grades'} for ${deleteRequest.termLabel ?? 'this term'}.`,
          });
          throw new Error(`${failedIds.length} of ${ids.length} grades could not be deleted. Try again for the remaining grades.`);
        }
        setGradeError(null);
        setDeleteRequest(null);
        return;
      }

      if (!deleteRequest.sectionType || deleteRequest.recordId === undefined) {
        throw new Error('The record to delete is unavailable.');
      }

      await deleteSection.mutateAsync({
        studentId: student.id,
        type: deleteRequest.sectionType,
        recordId: deleteRequest.recordId,
      });
      setDeleteRequest(null);
    } catch (err) {
      setDeleteError(
        err instanceof Error && err.message
          ? err.message
          : 'The record could not be deleted. Try again.',
      );
    }
  }

  return (
    <>
      {eyebrow}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <PageTitle>{displayName}</PageTitle>
          <MissingDobBadge missing={isDateOfBirthMissing} />
        </div>

        <div className="flex items-center gap-2">
          <SectionAction
            label="Delete student"
            onClick={() =>
              openDelete({
                kind: 'student',
                title: 'Delete student?',
                description: `This permanently deletes ${displayName} and all of their associated profiles and enrolments.`,
              })
            }
          />
          <button
            type="button"
            onClick={() => navigate(returnTo)}
            className="rounded-[7px] border border-line-2 bg-card px-3 py-2 text-[12px] font-semibold text-ink hover:bg-paper"
          >
            {backToRegister ? '← Back to register' : '← Back'}
          </button>
        </div>
      </div>

      <div className="mt-6">
        <Grid4>
          <Kpi
            label="Age"
            value={hasAge ? `${calculatedAge} yrs` : '–'}
            sub={
              isDateOfBirthMissing
                ? 'Date of birth not recorded'
                : student.dateOfBirth
                ? `Born ${formatDate(student.dateOfBirth)}`
                : 'Date of birth not recorded'
            }
            accent="blue"
          />
          <Kpi
            label="Programmes"
            value={fmt(programmes.length)}
            sub={programmes.join(', ') || 'No programmes recorded'}
            accent="purple"
          />
          <Kpi
            label="Enrolments"
            value={fmt(participations.length)}
            sub="Across all programmes"
            accent="green"
          />
          {/* <Kpi
            label="Data protection consent"
            value={consentLabel(consent)}
            accent={consent === true ? 'green' : 'red'}
          /> */}
        </Grid4>
      </div>

      <div className="mt-8 space-y-6">
        {/* Student details */}
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <Heading>Student details</Heading>
            </div>
            <SectionAction label="Edit details" onClick={() => openEditor('student')} />
          </div>
          <InfoTable rows={personalInfo} />
        </Card>

        {/* ASCG profile */}
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <Heading>ASCG profile</Heading>
              <p className="mt-1 text-[11px] text-muted">
                Family background, academic interests and career aspirations.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <SectionAction
                label={ascg ? 'Edit profile' : 'Add profile'}
                onClick={() => openEditor('ascg-profile')}
              />
              {ascg && (
                <SectionAction
                  label="Delete profile"
                  onClick={() =>
                    openDelete({
                      kind: 'section',
                      title: 'Delete ASCG profile?',
                      description: 'This will permanently delete the ASCG profile for this student.',
                      sectionType: 'ascg-profile',
                      recordId: ascg.id,
                    })
                  }
                  disabled={deleteStudent.isPending || deleteSection.isPending}
                />
              )}
            </div>
          </div>

          {ascg ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div>
                <h3 className="mb-2 text-[13px] font-semibold text-ink">Family background</h3>
                <InfoTable rows={familyInfo} />
              </div>
              <div>
                <h3 className="mb-2 text-[13px] font-semibold text-ink">
                  Academic interests and career aspirations
                </h3>
                <InfoTable rows={academicInfo} />
              </div>
            </div>
          ) : (
            <p className="py-4 text-[13px] text-muted">
              No ASCG profile has been added for this student.
            </p>
          )}
        </Card>

        {/* CBC profile */}
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <Heading>CBC profile</Heading>
              <p className="mt-1 text-[11px] text-muted">
                Technology background, programme completion and later outcomes.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <SectionAction
                label={cbc ? 'Edit profile' : 'Add profile'}
                onClick={() => openEditor('cbc-profile')}
              />
              {cbc && (
                <SectionAction
                  label="Delete profile"
                  onClick={() =>
                    openDelete({
                      kind: 'section',
                      title: 'Delete CBC profile?',
                      description: 'This will permanently delete the CBC profile for this student.',
                      sectionType: 'cbc-profile',
                      recordId: cbc.id,
                    })
                  }
                  disabled={deleteStudent.isPending || deleteSection.isPending}
                />
              )}
            </div>
          </div>

          {cbc ? (
            <InfoTable rows={cbcInfo} />
          ) : (
            <p className="py-4 text-[13px] text-muted">
              No CBC profile has been added for this student.
            </p>
          )}
        </Card>

        {hasAscgParticipation && (
          <Card>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <Heading>Subject grades</Heading>
                <p className="mt-1 text-[11px] text-muted">Academic results recorded by subject, year and term.</p>
              </div>
              {canManageGrades && (
                <SectionAction
                  label="Add or edit term grades"
                  onClick={() => openGradeBatch()}
                  disabled={!canEditGrades}
                  title={
                    subjectQuery.isError
                      ? 'Subjects could not be loaded'
                      : subjectsList.length === 0
                        ? 'No subjects are available'
                        : undefined
                  }
                />
              )}
            </div>
            {subjectQuery.isLoading ? (
              <p className="py-4 text-[12px] text-muted">Loading subjects…</p>
            ) : subjectQuery.isError ? (
              <Notice variant="err" title="Subjects unavailable"><p>{subjectQuery.error instanceof Error ? subjectQuery.error.message : 'The subject list could not be loaded.'}</p></Notice>
            ) : null}
            {gradeMatrices.length ? (
              <div className="space-y-5">
                {gradeMatrices.map((matrix) => (
                  <div key={matrix.year}>
                    <h3 className="mb-2 text-[13px] font-semibold text-ink">
                      Academic year {matrix.year}
                    </h3>
                    <TableWrap>
                      <Table>
                        <thead>
                          <tr>
                            <Th scope="col">Subject</Th>
                            {matrix.terms.map((term) => (
                              <Th key={term} scope="col">
                                <div className="flex items-center justify-between gap-3">
                                  <span>{term}</span>
                                  <div className="flex items-center gap-2">
                                    {canEditGrades && (
                                      <button
                                        type="button"
                                        aria-label={`Edit grades for ${matrix.year} ${term}`}
                                        className="text-[10px] font-semibold normal-case tracking-normal text-vf-blue hover:underline"
                                        onClick={() => openGradeBatch({ year: matrix.year, term })}
                                      >
                                        Edit
                                      </button>
                                    )}
                                    {canManageGrades && (
                                      <button
                                        type="button"
                                        aria-label={`Delete all grades for ${matrix.year} ${term}`}
                                        className="text-[10px] font-semibold normal-case tracking-normal text-muted hover:text-vf-red hover:underline"
                                        onClick={() => {
                                          const gradeIds = matrix.rows
                                            .map((row) => row.cells[term]?.grade.id)
                                            .filter((id): id is string | number => id !== undefined);
                                          if (gradeIds.length === 0) return;
                                          const termLabel = `Academic year ${matrix.year} ${term}`;
                                          openDelete({
                                            kind: 'term-grades',
                                            title: 'Delete all grades for this term?',
                                            description: `This will permanently delete all ${gradeIds.length} grades recorded for ${termLabel}.`,
                                            gradeIds,
                                            termLabel,
                                          });
                                        }}
                                      >
                                        Delete all
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </Th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {matrix.rows.map((row) => (
                            <Tr key={row.key}>
                              <Td className="font-medium text-ink">{row.label}</Td>
                              {matrix.terms.map((term) => {
                                const cell = row.cells[term];
                                if (!cell) {
                                  return <Td key={term}><Blank /></Td>;
                                }
                                return (
                                  <Td key={term}>
                                    <div className="inline-flex items-center gap-2">
                                      <strong className="text-[13px] text-ink">{cell.grade.grade}</strong>
                                      {canManageGrades && (
                                        <button
                                          type="button"
                                          aria-label={`Delete ${matrix.year} ${term} ${row.label} grade`}
                                          className="text-[11px] font-semibold text-muted hover:text-vf-red hover:underline"
                                          onClick={() =>
                                            openDelete({
                                              kind: 'grade',
                                              title: 'Delete subject grade?',
                                              description: `This will permanently delete the ${matrix.year} ${term} ${row.label} grade.`,
                                              recordId: cell.grade.id,
                                            })
                                          }
                                        >
                                          Delete
                                        </button>
                                      )}
                                    </div>
                                  </Td>
                                );
                              })}
                            </Tr>
                          ))}
                        </tbody>
                      </Table>
                    </TableWrap>
                  </div>
                ))}
              </div>
            ) : <p className="rounded-[7px] border border-dashed border-line p-4 text-[12px] text-muted">No subject grades recorded.</p>}
            {gradeError && !gradeBatchOpen && <div className="mt-3"><Notice variant="err" title="Grade change failed"><p>{gradeError}</p></Notice></div>}
          </Card>
        )}

        {/* Enrolment history */}
        <Card>
          <div className="mb-4">
            <Heading>Enrolment history</Heading>
            <p className="mt-1 text-[11px] text-muted">
              Enrolments are grouped by programme. Add or edit individual enrolments.
            </p>
          </div>

          {(
            [
              ['ASCG', 'ascg-participation'],
              ['CBC', 'cbc-participation'],
              ['SC', 'sc-participation'],
            ] as const
          ).map(([program, editorType]) => {
            const records = groupedParticipations[program];

            return (
              <div key={program} className="mb-6">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${getProgramBadgeClass(program)}`}
                    >
                      {programmeLabels[program]}
                    </span>
                    <span className="text-[11px] text-muted">
                      {fmt(records.length)} {records.length === 1 ? 'enrolment' : 'enrolments'}
                    </span>
                  </div>

                  <SectionAction
                    label="Add enrolment"
                    onClick={() => openEditor(editorType)}
                  />
                </div>

                {records.length ? (
                  <TableWrap>
                    <Table>
                      <thead>
                        <tr>
                          <Th>Year</Th>
                          {program === 'ASCG' && <Th>School</Th>}
                          {program === 'ASCG' && <Th>School code</Th>}
                          {program === 'ASCG' && <Th>Class</Th>}
                          {program === 'ASCG' && <Th>Exam code</Th>}
                          {program === 'CBC' && <Th>Track</Th>}
                          {program === 'CBC' && <Th>Cohort</Th>}
                          {program === 'SC' && <Th>Camp Type</Th>}
                          <Th>Actions</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {records.map((record) => (
                          <Tr key={record.id}>
                            <Td className="font-mono text-[12px]">{record.year}</Td>
                            {program === 'ASCG' && (
                              <>
                                <Td>{formatValue(record.venue)}</Td>
                                <Td>{formatValue(record.raw.schoolCode)}</Td>
                                <Td>{formatValue(record.raw.class)}</Td>
                                <Td>{formatValue(record.raw.examCode)}</Td>
                              </>
                            )}
                            {program === 'CBC' && (
                              <>
                                <Td>{formatValue(record.raw.track)}</Td>
                                <Td>{formatValue(formatCohort(record.raw.cohort))}</Td>
                              </>
                            )}
                            {program === 'SC' && (
                              <Td>{formatCampType(record.raw.type)}</Td>
                            )}
                            <Td>
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => openEditor(editorType, record)}
                                  aria-label={`Edit ${record.year} enrolment`}
                                  className="text-[12px] font-semibold text-vf-blue hover:underline"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openDelete({
                                      kind: 'section',
                                      title: `Delete ${programmeLabels[program]} enrolment?`,
                                      description: `This will permanently delete the ${record.year} ${programmeLabels[program]} enrolment.`,
                                      sectionType: editorType,
                                      recordId: record.entityId,
                                    })
                                  }
                                  disabled={deleteStudent.isPending || deleteSection.isPending}
                                  aria-label={`Delete ${record.year} enrolment`}
                                  className="text-[12px] font-semibold text-vf-red hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  Delete
                                </button>
                              </div>
                            </Td>
                          </Tr>
                        ))}
                      </tbody>
                    </Table>
                  </TableWrap>
                ) : (
                  <p className="rounded-[7px] border border-dashed border-line p-4 text-[12px] text-muted">
                    No {programmeLabels[program]} enrolments recorded.
                  </p>
                )}
              </div>
            );
          })}
        </Card>
      </div>

      {editor?.type === 'student' && (
        <StudentInformationModal student={student} onClose={closeEditor} />
      )}

      {editor && editor.type !== 'student' && (
        <SectionFormModal
          type={editor.type}
          student={student}
          record={editor.record}
          schools={schoolOptions}
          tracks={trackOptions}
          onClose={closeEditor}
        />
      )}

      {gradeBatchOpen && (
        <ModalShell title="Add or edit term grades" onClose={requestCloseGradeBatch}>
          <form onSubmit={submitGradeBatch}>
            <div className="max-h-[65vh] space-y-4 overflow-y-auto p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="text-[12px] font-semibold text-ink">
                  Academic year
                  <input
                    required
                    type="number"
                    min="1900"
                    max="9999"
                    step="1"
                    disabled={gradeBatchSaving}
                    value={gradeForm.year}
                    onChange={(e) => changeGradeYearOrTerm('year', e.target.value)}
                    className={inputClass}
                  />
                </label>
                <label className="text-[12px] font-semibold text-ink">
                  Term
                  <select
                    required
                    disabled={gradeBatchSaving}
                    value={gradeForm.term}
                    onChange={(e) => changeGradeYearOrTerm('term', e.target.value)}
                    className={inputClass}
                  >
                    <option value="">Select a term</option>
                    {['Term 1', 'Term 2', 'Term 3'].map((term) => (
                      <option key={term} value={term}>{term}</option>
                    ))}
                  </select>
                </label>
              </div>
              {subjectQuery.isError && <Notice variant="err" title="Subjects unavailable"><p>{subjectQuery.error instanceof Error ? subjectQuery.error.message : 'The subject list could not be loaded.'}</p></Notice>}
              {!subjectQuery.isError && !subjectQuery.isLoading && subjectsList.length === 0 && <Notice variant="warn" title="No subjects available"><p>The subject catalog is empty, so grades cannot be entered.</p></Notice>}
              {!gradeForm.term && !subjectQuery.isError && subjectsList.length > 0 && (
                <p className="text-[12px] text-muted">
                  Choose a term to load any saved grades and enter new ones. Clearing a saved grade removes it.
                </p>
              )}
              {pendingGradeChanges > 0 && (
                <p className="text-[12px] font-semibold text-vf-blue">
                  {pendingGradeChanges} {pendingGradeChanges === 1 ? 'change' : 'changes'} ready to save
                </p>
              )}
              {subjectsList.length > 0 && (
                <div className="overflow-hidden rounded-[7px] border border-line">
                  <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3 bg-paper px-3 py-2 text-[11px] font-semibold text-muted">
                    <span>Subject</span>
                    <span>Grade</span>
                  </div>
                  {subjectsList.map((subject) => {
                    const result = gradeResults[subject.id];
                    const savedGrade = gradeForm.baseline[subject.id];
                    return (
                      <div key={subject.id} className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-3 border-t border-line px-3 py-2.5">
                        <div>
                          <div className="text-[12px] font-medium text-ink">{subject.name}</div>
                          {result && (
                            <div className={`mt-1 text-[11px] ${result.ok ? 'text-vf-green' : 'text-vf-red'}`}>
                              {result.message}
                            </div>
                          )}
                          {savedGrade && (
                            <div className="mt-1 text-[11px] text-muted">Saved: {savedGrade}</div>
                          )}
                        </div>
                        <select
                          aria-label={`Grade for ${subject.name}`}
                          value={gradeForm.values[subject.id] ?? ''}
                          disabled={!gradeForm.term || subjectQuery.isLoading || subjectQuery.isError || gradeBatchSaving}
                          onChange={(e) => {
                            setGradeForm((current) => ({
                              ...current,
                              values: { ...current.values, [subject.id]: e.target.value },
                            }));
                            setGradeResults((current) => {
                              const next = { ...current };
                              delete next[subject.id];
                              return next;
                            });
                          }}
                          className={inputClass}
                        >
                          <option value="">—</option>
                          {'ABCDEF'.split('').map((grade) => (
                            <option key={grade} value={grade}>{grade}</option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              )}
              {gradeError && <Notice variant="err" title="Grades not saved"><p>{gradeError}</p></Notice>}
              {Object.values(gradeResults).some((result) => !result.ok) && (
                <Notice variant="warn" title="Some grades were not saved">
                  <p>
                    {Object.values(gradeResults).filter((result) => result.ok).length} saved,{' '}
                    {Object.values(gradeResults).filter((result) => !result.ok).length} failed.
                    Correct the failed subjects and submit again.
                  </p>
                </Notice>
              )}
            </div>
            <ModalFooter onCancel={requestCloseGradeBatch} saving={gradeBatchSaving} submitLabel="Save grades" />
          </form>
        </ModalShell>
      )}

      {deleteRequest && (
        <DeleteConfirmationModal
          request={deleteRequest}
          pending={deleteStudent.isPending || deleteSection.isPending || deleteGrade.isPending}
          error={deleteError}
          onCancel={closeDeleteConfirmation}
          onConfirm={confirmDelete}
        />
      )}
    </>
  );
}
