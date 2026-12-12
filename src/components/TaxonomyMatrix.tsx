import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { TaxonomyConfig } from '../types/library';
import type { ActiveFilters } from '../lib/libraryApi';

interface TaxonomyMatrixProps {
  taxonomy: TaxonomyConfig;
  filters: ActiveFilters;
  onToggleTag: (
    bucket: 'categories' | 'screenTypes' | 'uiElements' | 'flows',
    value: string,
  ) => void;
}

const DEFAULT_VISIBLE = 5;

export function TaxonomyMatrix({ taxonomy, filters, onToggleTag }: TaxonomyMatrixProps) {
  const [expanded, setExpanded] = useState(false);

  const columns: Array<{
    title: string;
    bucket: 'categories' | 'screenTypes' | 'uiElements' | 'flows';
    items: string[];
  }> = [
    { title: 'Categories', bucket: 'categories', items: taxonomy.categories },
    { title: 'Screens', bucket: 'screenTypes', items: taxonomy.screenTypes },
    { title: 'UI Elements', bucket: 'uiElements', items: taxonomy.uiElements },
    { title: 'Flows', bucket: 'flows', items: taxonomy.flows },
  ];

  const hasMore = columns.some((col) => col.items.length > DEFAULT_VISIBLE);

  return (
    <section className="mx-auto max-w-[1440px] px-4 pt-10 pb-12 sm:px-6 sm:pt-12 sm:pb-16 lg:px-8">
      <div className="grid grid-cols-2 gap-x-8 gap-y-8 md:grid-cols-4 lg:gap-x-12">
        {columns.map((column) => {
          const shown = expanded ? column.items : column.items.slice(0, DEFAULT_VISIBLE);
          const selected = filters[column.bucket];

          return (
            <div key={column.bucket} className="space-y-3">
              <h2 className="text-[13px] font-normal text-neutral-500 dark:text-[#8e8e93]">
                {column.title}
              </h2>
              <ul className="space-y-1.5">
                {shown.map((item) => {
                  const isActive = selected.includes(item);
                  return (
                    <li key={item}>
                      <button
                        type="button"
                        onClick={() => onToggleTag(column.bucket, item)}
                        className={`block w-full text-left text-lg leading-[1.25] font-bold tracking-[-0.02em] transition-colors sm:text-[22px] ${
                          isActive
                            ? 'text-blue-600 underline decoration-2 underline-offset-4 dark:text-white'
                            : 'text-neutral-900 hover:text-neutral-500 dark:text-white dark:hover:text-neutral-400'
                        }`}
                      >
                        {item}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>

      {hasMore && (
        <div className="mt-5">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 transition-colors hover:text-neutral-900 dark:text-neutral-500 dark:hover:text-neutral-200"
          >
            {expanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                Show fewer tags
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                Show all tags
              </>
            )}
          </button>
        </div>
      )}
    </section>
  );
}
