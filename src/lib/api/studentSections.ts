/**
 * Write operations for the student detail page. The API exposes separate
 * resources for the student, profiles, and programme enrolments.
 */
import { api } from './client';
import { isBackendConfigured } from './config';
import type {
  CbcOutcome,
  PriorTechEducation,
  PriorTechExperience,
  TechEngagement,
} from '../../types/backend';

type Nullable<T> = T | null;

export interface StudentDetailsPayload {
  firstName?: Nullable<string>;
  lastName?: Nullable<string>;
  dateOfBirth?: Nullable<string>;
  email?: Nullable<string>;
  phone?: Nullable<string>;
  address?: Nullable<string>;
  country?: Nullable<string>;
  yearJoined?: Nullable<number>;
  consent?: Nullable<boolean>;
}

export interface AscgProfilePayload {
  examCode?: Nullable<string>;
  schoolId?: Nullable<string>;
  fatherLastName?: Nullable<string>;
  fatherFirstName?: Nullable<string>;
  fatherPhone?: Nullable<string>;
  fatherEducation?: Nullable<string>;
  motherLastName?: Nullable<string>;
  motherFirstName?: Nullable<string>;
  motherPhone?: Nullable<string>;
  motherEducation?: Nullable<string>;
  numberOfBrothers?: Nullable<string>;
  numberOfSisters?: Nullable<string>;
  positionInFamily?: Nullable<string>;
  specialization?: Nullable<string>;
  favouriteSubject?: Nullable<string>;
  mostDifficultSubject?: Nullable<string>;
  careerChoice1?: Nullable<string>;
  careerChoice2?: Nullable<string>;
  parentalConsent?: Nullable<boolean>;
  year?: Nullable<number>;
}

export interface CbcProfilePayload {
  // school?: Nullable<string>;
  priorTechEducation?: Nullable<PriorTechEducation>;
  priorTechExperience?: Nullable<PriorTechExperience>;
  completedProgram?: Nullable<boolean>;
  outcomeAt6Months?: Nullable<CbcOutcome>;
  outcomeAt12Months?: Nullable<CbcOutcome>;
  roleTitle?: Nullable<string>;
  company?: Nullable<string>;
  industry?: Nullable<string>;
  techEngagementLevel?: Nullable<TechEngagement>;
}

export interface AscgParticipationPayload {
  schoolId: string;
  type: 'ASCG';
  examCode?: Nullable<string>;
  class?: Nullable<string>;
  year: number;
}

export interface CbcParticipationPayload {
  track?: Nullable<string>;
  trackId?: Nullable<string>;
  cohort?: Nullable<string>;
  year: number;
}

export interface ScParticipationPayload {
  school?: Nullable<string>;
  type?: Nullable<string>;
  year: number;
}

export type StudentSectionSaveInput =
  | { type: 'ascg-profile'; studentId: string; recordId?: string | number; payload: AscgProfilePayload }
  | { type: 'cbc-profile'; studentId: string; recordId?: string | number; payload: CbcProfilePayload }
  | {
      type: 'ascg-participation';
      studentId: string;
      recordId?: string | number;
      payload: AscgParticipationPayload;
    }
  | {
      type: 'cbc-participation';
      studentId: string;
      recordId?: string | number;
      payload: CbcParticipationPayload;
    }
  | { type: 'sc-participation'; studentId: string; recordId?: string | number; payload: ScParticipationPayload };

function createOrUpdate<T>(
  collectionPath: string,
  studentId: string,
  recordId: string | number | undefined,
  payload: T,
): Promise<unknown> {
  if (!isBackendConfigured) return Promise.resolve(undefined);
  return recordId === undefined
    ? api.post(collectionPath, { studentId, ...payload })
    : api.patch(`${collectionPath}/${encodeURIComponent(String(recordId))}`, payload);
}

export function saveStudentSection(input: StudentSectionSaveInput): Promise<unknown> {
  switch (input.type) {
    case 'ascg-profile':
      return createOrUpdate('/ascg-profile', input.studentId, input.recordId, input.payload);
    case 'cbc-profile':
      return createOrUpdate('/cbc-profile', input.studentId, input.recordId, input.payload);
    case 'ascg-participation':
      return createOrUpdate('/ascg-participation', input.studentId, input.recordId, input.payload);
    case 'cbc-participation':
      return createOrUpdate('/cbc-participation', input.studentId, input.recordId, input.payload);
    case 'sc-participation':
      return createOrUpdate('/sc-participation', input.studentId, input.recordId, input.payload);
  }
}

export function deleteStudentSection(input: { studentId: string; type: string; recordId: string | number }): Promise<unknown> {
  if (!isBackendConfigured) return Promise.resolve(undefined);

  const id = encodeURIComponent(String(input.recordId));

  switch (input.type) {
    case 'ascg-profile':
      return api.delete(`/ascg-profile/${id}`);
    case 'cbc-profile':
      return api.delete(`/cbc-profile/${id}`);
    case 'ascg-participation':
      return api.delete(`/ascg-participation/${id}`);
    case 'cbc-participation':
      return api.delete(`/cbc-participation/${id}`);
    case 'sc-participation':
      return api.delete(`/sc-participation/${id}`);
    default:
      return Promise.reject(new Error(`Unsupported student section type: ${input.type}`));
  }
}

export function deleteStudent(id: string): Promise<unknown> {
  if (!isBackendConfigured) return Promise.resolve(undefined);
  return api.delete(`/students/${encodeURIComponent(id)}`);
}
