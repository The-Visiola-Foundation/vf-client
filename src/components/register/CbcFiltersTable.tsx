import { useLocation, useNavigate } from 'react-router-dom';
import type { CbcParticipationRow } from '../../types/mis';
import { Cell } from '../ui/primitives';
import { Table, TableWrap, Td, TdNum, Th, Tr } from '../ui/table';
import { Eye, Trash2Icon } from 'lucide-react'
import { fmtDate, properNoun } from '../../lib/format';
import { MissingDobBadge } from './MissingDobBadge';

const DISPLAY_COLS: Array<{
  k: keyof CbcParticipationRow;
  t: string;
  w?: string;
}> = [
  { k: 'firstName', t: 'Student Name' },
  { k: 'dateOfBirth', t: 'Date of Birth' },
  { k: 'country', t: 'Country' },
  { k: 'year', t: 'Year' },
  { k: 'cohort', t: 'Cohort' },
  { k: 'trackName', t: 'Track' },

];


export function CbcFiltersTable({
  rows,
  onDelete,
}: {
  rows: CbcParticipationRow[];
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
                <Td>
                  <Cell value={r.country} />
                </Td>
                <TdNum>
                  <Cell value={r.year} />
                </TdNum>
                <Td>
                  <Cell value={properNoun(r.cohort)} />
                </Td>
                <Td>
                  <Cell value={r.trackName ?? '—'} />
                </Td>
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
