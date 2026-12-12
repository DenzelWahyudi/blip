import { useEffect, useState } from 'react';
import {
  Check,
  Eye,
  Layers,
  Monitor,
  Route,
  SlidersHorizontal,
  Smartphone,
  SquareStack,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { PlatformKind, TaxonomyConfig } from '../types/library';
import {
  countActiveTaxonomyFilters,
  TAXONOMY_BUCKETS,
  type ActiveFilters,
  type TaxonomyBucket,
} from '../lib/libraryApi';
import { FilterTagDropdowns } from './FilterTagDropdowns';

interface FilterToolbarProps {
  filters: ActiveFilters;
  taxonomy: TaxonomyConfig;
  totalResults: number;
  onUpdateFilters: (updater: (prev: ActiveFilters) => ActiveFilters) => void;
  onResetFilters: () => void;
}

const BUCKET_ICONS: Record<TaxonomyBucket, LucideIcon> = {
  categories: Layers,
  screenTypes: SquareStack,
  uiElements: Eye,
  flows: Route,
};

const PLATFORMS: Array<{ value: PlatformKind; label: string; icon: LucideIcon }> = [
  { value: 'Web', label: 'Web', icon: Monitor },
  { value: 'iOS', label: 'iOS', icon: Smartphone },
];

const SORT_TABS: Array<{ label: string; value: ActiveFilters['sortBy'] }> = [
  { label: 'Latest', value: 'latest' },
  { label: 'Featured', value: 'featured' },
  { label: 'A–Z', value: 'name' },
];

/**
 * Renders the home filter toolbar, inline taxonomy tag dropdowns, and the
 * centered two-column filter modal.
 */
export function FilterToolbar({
  filters,
  taxonomy,
  totalResults,
  onUpdateFilters,
  onResetFilters,
}: FilterToolbarProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [activeBucket, setActiveBucket] = useState<TaxonomyBucket>('categories');
  const activeCount = countActiveTaxonomyFilters(filters) + (filters.query ? 1 : 0);

  useEffect(() => {
    if (!modalOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setModalOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen]);

  const toggleBucketTag = (bucket: TaxonomyBucket, tag: string) => {
    onUpdateFilters((prev) => {
      const exists = prev[bucket].includes(tag);
      return {
        ...prev,
        [bucket]: exists ? prev[bucket].filter((t) => t !== tag) : [...prev[bucket], tag],
      };
    });
  };

  const activeBucketMeta =
    TAXONOMY_BUCKETS.find((item) => item.bucket === activeBucket) ?? TAXONOMY_BUCKETS[0];
  const activeBucketOptions = taxonomy[activeBucketMeta.optionsKey];
  const activeBucketSelected = filters[activeBucketMeta.bucket];

  return (
    <>
      <div className="mx-auto max-w-[1440px] px-4 pt-2 pb-5 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          {/* Left: Platform Pill Switch + Vertical Divider + Inline Filter Tag Dropdowns */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3.5">
            <div
              role="group"
              aria-label="Platform"
              className="inline-flex h-9 items-center rounded-full bg-neutral-200/80 p-1 dark:bg-[#262626]"
            >
              {PLATFORMS.map(({ value, label }) => {
                const active = filters.platform === value;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      onUpdateFilters((prev) => ({ ...prev, platform: value }))
                    }
                    className={`inline-flex h-7 items-center justify-center rounded-full px-3 text-[13px] transition-colors ${
                      active
                        ? 'bg-white font-semibold text-neutral-950 shadow-xs dark:bg-[#111111] dark:text-white dark:shadow-none'
                        : 'font-medium text-neutral-500 hover:text-neutral-900 dark:text-[#878787] dark:hover:text-neutral-200'
                    }`}
                  >
                    <span className="text-trim-cap leading-none">{label}</span>
                  </button>
                );
              })}
            </div>

            <span
              aria-hidden="true"
              className="hidden h-5 w-px bg-neutral-300 sm:inline-block dark:bg-white/[0.12]"
            />

            <FilterTagDropdowns
              taxonomy={taxonomy}
              filters={filters}
              onToggleTag={toggleBucketTag}
            />
          </div>

          {/* Right: Stacked Count + Sort Tabs + Reset + Filter Modal Trigger */}
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <div className="text-right text-[11px] leading-[1.25] text-neutral-500 dark:text-neutral-400">
              <span className="block">Showing</span>
              <span className="block font-medium text-neutral-700 dark:text-neutral-300">
                {totalResults} {totalResults === 1 ? 'reference' : 'references'}
              </span>
            </div>

            <span
              aria-hidden="true"
              className="hidden h-5 w-px bg-neutral-300 sm:inline-block dark:bg-white/[0.12]"
            />

            <div className="flex items-center gap-4 sm:gap-5">
              {SORT_TABS.map((tab) => {
                const active = filters.sortBy === tab.value;
                return (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() =>
                      onUpdateFilters((prev) => ({ ...prev, sortBy: tab.value }))
                    }
                    className={`relative pt-1 pb-1.5 text-[13px] font-semibold transition-colors ${
                      active
                        ? 'text-neutral-950 dark:text-white'
                        : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-500 dark:hover:text-neutral-200'
                    }`}
                  >
                    {tab.label}
                    {active && (
                      <span className="absolute right-0 bottom-0 left-0 h-[2px] bg-neutral-950 dark:bg-white" />
                    )}
                  </button>
                );
              })}
            </div>

            {activeCount > 0 && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-neutral-600 transition-colors hover:bg-neutral-200/70 dark:text-neutral-300 dark:hover:bg-white/10"
              >
                <X className="h-3 w-3" />
                Reset ({activeCount})
              </button>
            )}

            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className={`inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium transition-colors ${
                activeCount > 0
                  ? 'border-[1.5px] border-neutral-900 bg-neutral-900/[0.04] text-neutral-950 dark:border-white dark:bg-white/[0.06] dark:text-white'
                  : 'border border-neutral-300 text-neutral-800 hover:border-neutral-400 hover:bg-neutral-100 dark:border-white/[0.14] dark:text-neutral-200 dark:hover:border-white/30 dark:hover:bg-white/[0.05]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="text-trim-cap leading-none">Filter</span>
              {activeCount > 0 && (
                <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-neutral-900 px-1 text-[11px] font-bold leading-none text-white dark:bg-white dark:text-neutral-950">
                  {activeCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Active Search Query Pill (when a text query is active) */}
        {filters.query && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-neutral-300 bg-neutral-100 px-3 py-1 text-xs font-medium text-neutral-800 dark:border-white/[0.14] dark:bg-white/[0.06] dark:text-neutral-200">
              Search: &ldquo;{filters.query}&rdquo;
              <button
                type="button"
                onClick={() => onUpdateFilters((p) => ({ ...p, query: '' }))}
                className="rounded-full p-0.5 hover:bg-neutral-300 dark:hover:bg-white/15"
                aria-label="Clear search query"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          </div>
        )}
      </div>

      {/* Centered Multi-Filter Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-fade-in"
          onClick={() => setModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="filter-modal-title"
            className="flex h-[min(540px,85vh)] w-full max-w-[740px] flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl animate-slide-up dark:border-white/[0.1] dark:bg-gradient-to-b dark:from-[#232326] dark:to-[#1a1a1d]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Bar */}
            <div className="flex items-center justify-between gap-2 border-b border-neutral-200 px-4 py-3 sm:px-5 sm:py-3.5 dark:border-white/[0.08]">
              <h3
                id="filter-modal-title"
                className="shrink-0 whitespace-nowrap text-sm font-medium text-neutral-600 dark:text-neutral-300"
              >
                Filter Library
              </h3>

              <div className="flex items-center gap-1.5 sm:gap-2">
                <div
                  role="group"
                  aria-label="Platform filter"
                  className="flex items-center gap-0.5 sm:gap-1"
                >
                  {PLATFORMS.map(({ value, label, icon: Icon }) => {
                    const active = filters.platform === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() =>
                          onUpdateFilters((prev) => ({ ...prev, platform: value }))
                        }
                        aria-pressed={active}
                        title={label}
                        className={`inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium transition-colors sm:h-8 sm:gap-1.5 sm:px-2.5 sm:text-xs ${
                          active
                            ? 'bg-neutral-900 text-white dark:bg-white/[0.14] dark:text-white'
                            : 'text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/[0.06] dark:hover:text-white'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>

                <span
                  aria-hidden="true"
                  className="h-4 w-px bg-neutral-200 dark:bg-white/[0.1]"
                />

                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg p-1.5 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
                  aria-label="Close filters"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Two-Column Body: Left Bucket Sidebar + Right Options List */}
            <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
              <nav
                aria-label="Filter categories"
                className="flex shrink-0 gap-1 overflow-x-auto border-b border-neutral-200 p-2.5 sm:w-52 sm:flex-col sm:overflow-y-auto sm:border-b-0 sm:p-3 dark:border-white/[0.08]"
              >
                {TAXONOMY_BUCKETS.map(({ bucket, label }) => {
                  const Icon = BUCKET_ICONS[bucket];
                  const isActive = activeBucket === bucket;
                  const count = filters[bucket].length;

                  return (
                    <button
                      key={bucket}
                      type="button"
                      onClick={() => setActiveBucket(bucket)}
                      className={`flex shrink-0 items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-semibold transition-colors sm:w-full ${
                        isActive
                          ? 'bg-neutral-100 text-neutral-950 dark:bg-white/[0.1] dark:text-white'
                          : 'text-neutral-600 hover:bg-neutral-100/70 hover:text-neutral-950 dark:text-neutral-300 dark:hover:bg-white/[0.05] dark:hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4 shrink-0 opacity-85" />
                        <span>{label}</span>
                      </span>
                      {count > 0 && (
                        <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-neutral-900 px-1.5 text-[11px] font-bold text-white dark:bg-white dark:text-neutral-950">
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>

              <div className="flex-1 overflow-y-auto px-4 py-3.5 sm:px-6 sm:py-4">
                <p className="mb-2 px-2.5 text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  {activeBucketMeta.modalTitle}
                </p>
                <div className="space-y-0.5">
                  {activeBucketOptions.map((item) => {
                    const selected = activeBucketSelected.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleBucketTag(activeBucketMeta.bucket, item)}
                        className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-[13px] font-semibold transition-colors ${
                          selected
                            ? 'bg-neutral-100 text-neutral-950 dark:bg-white/[0.09] dark:text-white'
                            : 'text-neutral-800 hover:bg-neutral-100/70 dark:text-neutral-100 dark:hover:bg-white/[0.05]'
                        }`}
                      >
                        <span className="truncate">{item}</span>
                        {selected && (
                          <Check className="h-4 w-4 shrink-0 text-neutral-900 dark:text-white" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-neutral-200 px-5 py-3.5 dark:border-white/[0.08]">
              <button
                type="button"
                onClick={onResetFilters}
                className="text-sm font-medium text-neutral-600 transition-colors hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
              >
                Clear all
              </button>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-full bg-neutral-900 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                Show {totalResults} {totalResults === 1 ? 'result' : 'results'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
