import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import type { TaxonomyConfig } from '../types/library';
import {
  TAXONOMY_BUCKETS,
  type ActiveFilters,
  type TaxonomyBucket,
} from '../lib/libraryApi';

interface FilterTagDropdownsProps {
  taxonomy: TaxonomyConfig;
  filters: ActiveFilters;
  onToggleTag: (bucket: TaxonomyBucket, value: string) => void;
}

/**
 * Renders the four taxonomy filter buckets as inline pill dropdowns with
 * multi-select checkbox popovers.
 */
export function FilterTagDropdowns({
  taxonomy,
  filters,
  onToggleTag,
}: FilterTagDropdownsProps) {
  const [openBucket, setOpenBucket] = useState<TaxonomyBucket | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openBucket) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpenBucket(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenBucket(null);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openBucket]);

  return (
    <div ref={containerRef} className="flex flex-wrap items-center gap-2">
      {TAXONOMY_BUCKETS.map(({ bucket, label, optionsKey }) => {
        const options = taxonomy[optionsKey];
        const selected = filters[bucket];
        const isOpen = openBucket === bucket;
        const hasSelection = selected.length > 0;
        const pinnedSelected = options.filter((item) => selected.includes(item));

        return (
          <div key={bucket} className="relative">
            <button
              type="button"
              onClick={() => setOpenBucket((prev) => (prev === bucket ? null : bucket))}
              aria-expanded={isOpen}
              aria-haspopup="listbox"
              className={`inline-flex h-9 items-center gap-2 rounded-full pl-3.5 text-[13px] font-medium transition-colors ${
                hasSelection
                  ? 'border-[1.5px] border-neutral-900 bg-neutral-900/[0.04] pr-2.5 text-neutral-950 dark:border-white dark:bg-white/[0.06] dark:text-white'
                  : isOpen
                    ? 'border border-neutral-400 bg-neutral-100 pr-3 text-neutral-950 dark:border-white/30 dark:bg-white/[0.08] dark:text-white'
                    : 'border border-neutral-300 bg-transparent pr-3 text-neutral-800 hover:border-neutral-400 hover:bg-neutral-100 dark:border-white/[0.14] dark:text-neutral-200 dark:hover:border-white/30 dark:hover:bg-white/[0.05]'
              }`}
            >
              <span className="text-trim-cap leading-none">{label}</span>
              {hasSelection ? (
                <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-neutral-900 px-1 text-[11px] font-bold leading-none text-white dark:bg-white dark:text-neutral-950">
                  {selected.length}
                </span>
              ) : (
                <ChevronDown
                  className={`h-3.5 w-3.5 text-neutral-500 transition-transform duration-150 dark:text-neutral-400 ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                />
              )}
            </button>

            {isOpen && (
              <div
                role="listbox"
                aria-multiselectable="true"
                aria-label={label}
                className="absolute top-full left-0 z-40 mt-2 w-60 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl animate-fade-in sm:w-64 dark:border-white/[0.12] dark:bg-gradient-to-b dark:from-[#252528] dark:to-[#1b1b1e]"
              >
                <div className="border-b border-neutral-200 px-3.5 py-2.5 text-xs font-medium text-neutral-500 dark:border-white/[0.08] dark:text-neutral-400">
                  {label}
                </div>

                <div className="max-h-80 overflow-y-auto p-1.5">
                  {pinnedSelected.length > 0 && (
                    <>
                      <div className="space-y-0.5">
                        {pinnedSelected.map((item) => (
                          <TagCheckboxRow
                            key={`pinned-${item}`}
                            label={item}
                            checked
                            onToggle={() => onToggleTag(bucket, item)}
                          />
                        ))}
                      </div>
                      <div className="my-1.5 border-t border-neutral-200 dark:border-white/[0.08]" />
                    </>
                  )}

                  <div className="space-y-0.5">
                    {options.map((item) => (
                      <TagCheckboxRow
                        key={item}
                        label={item}
                        checked={selected.includes(item)}
                        onToggle={() => onToggleTag(bucket, item)}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function TagCheckboxRow({
  label,
  checked,
  onToggle,
}: {
  label: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={checked}
      onClick={onToggle}
      className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-neutral-900 transition-colors hover:bg-neutral-100 dark:text-neutral-100 dark:hover:bg-white/[0.08]"
    >
      <span
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] transition-colors ${
          checked
            ? 'bg-neutral-900 text-white dark:bg-[#525258] dark:text-white'
            : 'bg-neutral-200 dark:bg-[#3a3a3f]'
        }`}
      >
        {checked && <Check className="h-3 w-3 stroke-[2.5]" />}
      </span>
      <span className="truncate">{label}</span>
    </button>
  );
}
