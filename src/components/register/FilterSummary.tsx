import { X } from 'lucide-react';

export interface FilterSummaryChip {
  key: string;
  label: string;
}

interface FilterSummaryProps {
  noun: string;
  chips: FilterSummaryChip[];
  visibleCount: number;
  totalCount: number;
  busy?: boolean;
  onRemove: (key: string) => void;
  onClear: () => void;
}

export function FilterSummary({
  noun,
  chips,
  visibleCount,
  totalCount,
  busy = false,
  onRemove,
  onClear,
}: FilterSummaryProps) {
  return (
    <div className="mb-3 rounded-lg border border-line bg-card px-3.5 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          {chips.length > 0 && (
            <div className="mb-2 flex flex-wrap items-center gap-2">
              {chips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => onRemove(chip.key)}
                  aria-label={`Remove ${chip.label} filter`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-vf-blue/30 bg-vf-blue/10 px-2.5 py-1 text-[11.5px] font-semibold text-vf-blue hover:bg-vf-blue/15"
                >
                  {chip.label}
                  <X size={12} aria-hidden="true" />
                </button>
              ))}
              <button
                type="button"
                onClick={onClear}
                className="text-[11.5px] font-semibold text-muted underline-offset-2 hover:text-ink hover:underline"
              >
                Clear all
              </button>
            </div>
          )}

          <p className="text-[12.5px] text-muted" aria-live="polite">
            {busy ? (
              'Applying filters…'
            ) : (
              <>Showing <b className="font-mono tabular-nums text-ink">{visibleCount}</b> of{' '}
              <b className="font-mono tabular-nums text-ink">{totalCount}</b> {noun}</>
            )}
          </p>
        </div>

        {busy && (
          <span className="mt-0.5 h-4 w-4 animate-spin rounded-full border-2 border-vf-blue border-t-transparent" aria-label="Refreshing results" />
        )}
      </div>
    </div>
  );
}
