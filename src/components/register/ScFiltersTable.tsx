import { useLocation, useNavigate } from 'react-router-dom';
import type { ScParticipationRow } from '../../types/mis';
import { Cell } from '../ui/primitives';
import { Table, TableWrap, Td, TdNum, Th, Tr } from '../ui/table';
import { CircleCheckBig, Eye, Trash2Icon } from 'lucide-react'
import { ageOf, fmtDate } from '../../lib/format';
import { MissingDobBadge } from './MissingDobBadge';

const DISPLAY_COLS: Array<{
  k: keyof ScParticipationRow;
  t: string;
  w?: string;
}> = [
  { k: 'firstName', t: 'Student Name' },
  { k: 'dateOfBirth', t: 'Date of Birth' },
  { k: 'age', t: 'Age', w: '50px' },
  { k: 'type', t: 'Camp Type' },
  { k: 'year', t: 'Year' },

];

export function ScFiltersTable({
  rows,
  onDelete,
}: {
  rows: ScParticipationRow[];
  onDelete: (recordId: string, studentId: string) => void;
}) {
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <>
      <TableWrap className="max-h-[66vh]">
        <Table>
          <thead>
            <tr>
              {DISPLAY_COLS.map((c) => (
                <Th key={c.k} style={c.w ? { minWidth: c.w } : undefined}>
                  {c.t}

                </Th>
              ))}
              <Th>Action</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <Tr key={r.id}>
                <Td>
                  <span className="inline-flex items-center gap-2">
                    {`${r.firstName} ${r.lastName}`}
                    <MissingDobBadge missing={r.isDateOfBirthMissing} />
                    {r.parentalConsent && (
                      <CircleCheckBig size={16} color="green" />
                    )}
                  </span>
                </Td>
                <Td>
                  <Cell
                    value={
                      r.isDateOfBirthMissing === true
                        ? null
                        : fmtDate(r.dateOfBirth)
                    }
                  />
                </Td>
                <TdNum>
                  <Cell
                    value={
                      r.isDateOfBirthMissing === true
                        ? null
                        : ageOf(r.dateOfBirth)
                    }
                  />
                </TdNum>
                <Td>
                  <Cell value={r.type?.toLocaleUpperCase() ?? '—'} />
                </Td>
                <TdNum>
                  <Cell value={r.year} />
                </TdNum>
                <Td className='space-x-4'>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        {
                          pathname: `/students/${encodeURIComponent(r.studentId)}`,
                          search: location.search,
                        },
                        {
                          state: {
                            from: {
                              pathname: location.pathname,
                              search: location.search,
                            },
                          },
                        }
                      )
                    }
                    className="rounded-[7px] border border-line-2 bg-card px-3 py-1.5 font-semibold text-ink transition hover:border-vf-blue hover:text-vf-blue"
                  >
                    <Eye />
                  </button>
                  <button
                    className="rounded-[7px] border border-line-2 bg-card px-3 py-1.5 font-semibold text-ink transition hover:border-vf-red hover:text-vf-red"
                    onClick={() => onDelete(r.id, r.studentId)}
                  >
                    <Trash2Icon />
                  </button>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </TableWrap>
    </>
  );
}
