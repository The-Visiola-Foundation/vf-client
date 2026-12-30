export type Role = 'admin' | 'owner' | 'user_admin' | 'impact_editor' | 'key_staff' | 'staff' | 'board';

export type PageId =
  | 'overview'
  | 'reach'
  | 'ascg'
  | 'cbc'
  | 'sc'
  | 'register'
  | 'filters'
  | 'cbc-participation'
  | 'sc-participation'
  | 'quality'
  | 'board'
  | 'proposed';

export interface RoleDef {
  id: Role;
  label: string;
  /** How the role is described in the footer of every page. */
  footer: string;
}

export interface PageDef {
  id: PageId;
  label: string;
  group: string;
  /** When true, the page is routable but hidden from the Rail menu. */
  hidden?: boolean;
}

/* ── Access model. Mirrors the SQL grants; the database is what enforces
      it for real, this only decides what the interface offers. ─────── */
export const ACCESS: Record<Role, PageId[]> = {
  admin: ['overview', 'reach', 'ascg', 'cbc', 'sc', 'register', 'filters', 'cbc-participation', 'sc-participation', 'quality', 'board', 'proposed'],
  owner: ['overview', 'reach', 'ascg', 'cbc', 'sc', 'board'],
  user_admin: ['overview', 'reach', 'ascg', 'cbc', 'sc', 'register', 'filters', 'cbc-participation', 'sc-participation', 'board'],
  impact_editor: ['overview', 'reach', 'ascg', 'cbc', 'sc', 'board'],
  key_staff: ['overview', 'reach', 'ascg', 'cbc', 'sc', 'register', 'filters', 'cbc-participation', 'sc-participation', 'board'],
  staff: ['overview', 'reach', 'ascg', 'cbc', 'sc', 'register', 'filters', 'cbc-participation', 'sc-participation', 'board'],
  board: ['board'],
};

export const ROLES: RoleDef[] = [
  { id: 'admin', label: 'Technical admin', footer: 'technical admin' },
  { id: 'owner', label: 'Owner', footer: 'owner' },
  { id: 'user_admin', label: 'User administrator', footer: 'user administrator' },
  { id: 'impact_editor', label: 'Impact data editor', footer: 'impact data editor' },
  { id: 'key_staff', label: 'Key staff', footer: 'key staff' },
  { id: 'staff', label: 'Programme staff', footer: 'programme staff' },
  { id: 'board', label: 'Board', footer: 'Board member' },
];

export const PAGES: PageDef[] = [
  { id: 'overview', label: 'Overview', group: 'Programmes' },
  { id: 'reach', label: 'Enrolment', group: 'Programmes' },
  { id: 'ascg', label: 'ASCG Academic', group: 'Programmes' },
  { id: 'cbc', label: 'Coding Boot Camp', group: 'Programmes' },
  { id: 'sc', label: 'STEM Camps', group: 'Programmes' },
  { id: 'register', label: 'Student Register', group: 'Records' },
  { id: 'filters', label: 'ASCG Participation', group: 'Records', hidden: true },
  { id: 'cbc-participation', label: 'CBC Participation', group: 'Records', hidden: true },
  { id: 'sc-participation', label: 'STEM Camps Participation', group: 'Records', hidden: true },
  // { id: 'quality', label: 'Data Quality', group: 'Records' },
  { id: 'board', label: 'Board Summary', group: 'Governance' },
  // { id: 'proposed', label: 'Metrics to Add', group: 'Governance' },
];

export const DEFAULT_ROLE: Role = 'admin';

export function isRole(value: unknown): value is Role {
  return value === 'admin' || value === 'owner' || value === 'user_admin' || value === 'impact_editor' || value === 'key_staff' || value === 'staff' || value === 'board';
}

export function isPage(value: unknown): value is PageId {
  return PAGES.some((p) => p.id === value);
}

export function canAccess(role: Role, page: PageId): boolean {
  return ACCESS[role].includes(page);
}

export function firstAllowedPage(role: Role): PageId {
  return ACCESS[role][0];
}

export function roleLabel(role: Role): string {
  return ROLES.find((r) => r.id === role)?.footer ?? role;
}

/**
 * Role-based menu: only the pages this role may actually open.
 * Keeps the `PAGES` ordering so groups stay in the same order.
 */
export function pagesForRole(role: Role): PageDef[] {
  const allowed = ACCESS[role];
  return PAGES.filter((p) => allowed.includes(p.id));
}
