import { api } from './client';
import { isBackendConfigured } from './config';

export interface StudentGradePayload {
  studentId: string;
  academicYear: number;
  subjectId: string;
  term: 'Term 1' | 'Term 2' | 'Term 3';
  grade: 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
}

export type StudentGradePatch = Omit<StudentGradePayload, 'studentId'>;

export async function fetchSubjects(signal?: AbortSignal): Promise<unknown> {
  if (!isBackendConfigured) return [];
  return api.get('/subjects', { signal });
}

export function createStudentGrade(payload: StudentGradePayload): Promise<unknown> {
  if (!isBackendConfigured) return Promise.resolve(undefined);
  return api.post('/student-grades', payload);
}

export function updateStudentGrade(id: string | number, payload: StudentGradePatch): Promise<unknown> {
  if (!isBackendConfigured) return Promise.resolve(undefined);
  return api.patch(`/student-grades/${encodeURIComponent(String(id))}`, payload);
}

export function deleteStudentGrade(id: string | number): Promise<unknown> {
  if (!isBackendConfigured) return Promise.resolve(undefined);
  return api.delete(`/student-grades/${encodeURIComponent(String(id))}`);
}
