import { useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import type { PlatformKind, ScopeKind, TaxonomyConfig } from '../types/library';
import { countActiveTaxonomyFilters } from '../lib/libraryApi';
import type { ActiveFilters } from '../lib/libraryApi';

interface FilterToolbarProps {
  filters: ActiveFilters;
  taxonomy: TaxonomyConfig;
  totalResults: number;
  onUpdateFilters: (updater: (prev: ActiveFilters) => ActiveFilters) => void;
  onResetFilters: () => void;
}

const PLATFORMS: Array<'All' | PlatformKind> = ['All', 'Web', 'Site', 'iOS', 'Android'];
const SCOPES: Array<{ label: string; value: 'All' | ScopeKind }> = [
  { label: 'All', value: 'All' },
  { label: 'Apps', value: 'App' },
  { label: 'Sites', value: 'Site' },
];
const SORT_TABS: Array<{ label: string; value: ActiveFilters['sortBy'] }> = [
  { label: 'Latest', value: 'latest' },
  { label: 'Featured', value: 'featured' },
  { label: 'A–Z', value: 'name' },
];

export function FilterToolbar({
  filters,
  taxonomy,
  totalResults,
  onUpdateFilters,
  onResetFilters,
}: FilterToolbarProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const activeCount = countActiveTaxonomyFilters(filters) + (filters.query ? 1 : 0);

  const toggleBucketTag = (
    bucket: 'categories' | 'screenTypes' | 'uiElements' | 'flows',
    tag: string,
  ) => {
    onUpdateFilters((prev) => {
      const exists = prev[bucket].includes(tag);
      return {
        ...prev,
        [bucket]: exists ? prev[bucket].filter((t) => t !== tag) : [...prev[bucket], tag],
      };
    });
  };

  return (
    <>
      <div className="mx-auto max-w-[1440px] px-4 pt-3 pb-5 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200/80 pb-3 dark:border-neutral-800/80">
          {/* Left: Platform Pill Switch + Sort Tabs */}
          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <div className="inline-flex items-center rounded-full border border-neutral-200 bg-neutral-100 p-0.5 dark:border-neutral-800 dark:bg-[#1a1a1d]">
              {PLATFORMS.map((platform) => {
                const active = filters.platform === platform;
                return (
                  <button
                    key={platform}
                    type="button"
                    onClick={() =>
                      onUpdateFilters((prev) => ({ ...prev, platform }))
                    }
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-neutral-900 text-white shadow-xs dark:bg-neutral-700/90 dark:text-white'
                        : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
                    }`}
                  >
                    {platform}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-5">
              {SORT_TABS.map((tab) => {
                const active = filters.sortBy === tab.value;
                return (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() =>
                      onUpdateFilters((prev) => ({ ...prev, sortBy: tab.value }))
                    }
                    className={`relative py-1.5 text-sm font-medium transition-colors ${
                      active
                        ? 'text-neutral-950 dark:text-white'
                        : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
                    }`}
                  >
                    {tab.label}
                    {active && (
                      <span className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-neutral-950 dark:bg-white" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Count + Filter Drawer Trigger */}
          <div className="flex items-center gap-3">
            <span className="text-xs text-neutral-500 dark:text-neutral-400">
              {totalResults} {totalResults === 1 ? 'reference' : 'references'}
            </span>

            {activeCount > 0 && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1 rounded-full border border-neutral-200 px-2.5 py-1 text-xs font-medium text-neutral-600 transition-colors hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                <X className="h-3 w-3" />
                Reset ({activeCount})
              </button>
            )}

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-2 rounded-full border border-neutral-200 bg-white px-3.5 py-1.5 text-sm font-medium text-neutral-800 transition-colors hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#1c1c1e] dark:text-neutral-100 dark:hover:bg-[#252529]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Filter</span>
              {activeCount > 0 && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-neutral-900 px-1 text-[10px] font-bold text-white dark:bg-white dark:text-neutral-950">
                  {activeCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Active Filter Pills Strip */}
        {(activeCount > 0 || filters.scope !== 'All') && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {filters.scope !== 'All' && (
              <FilterChip
                label={`Scope: ${filters.scope === 'App' ? 'Apps' : 'Sites'}`}
                onRemove={() => onUpdateFilters((p) => ({ ...p, scope: 'All' }))}
              />
            )}
            {filters.platform !== 'All' && (
              <FilterChip
                label={`Platform: ${filters.platform}`}
                onRemove={() => onUpdateFilters((p) => ({ ...p, platform: 'All' }))}
              />
            )}
            {filters.query && (
              <FilterChip
                label={`Search: "${filters.query}"`}
                onRemove={() => onUpdateFilters((p) => ({ ...p, query: '' }))}
              />
            )}
            {filters.categories.map((cat) => (
              <FilterChip
                key={`cat-${cat}`}
                label={cat}
                onRemove={() => toggleBucketTag('categories', cat)}
              />
            ))}
            {filters.screenTypes.map((st) => (
              <FilterChip
                key={`st-${st}`}
                label={`Screen: ${st}`}
                onRemove={() => toggleBucketTag('screenTypes', st)}
              />
            ))}
            {filters.uiElements.map((ui) => (
              <FilterChip
                key={`ui-${ui}`}
                label={`UI: ${ui}`}
                onRemove={() => toggleBucketTag('uiElements', ui)}
              />
            ))}
            {filters.flows.map((fl) => (
              <FilterChip
                key={`fl-${fl}`}
                label={`Flow: ${fl}`}
                onRemove={() => toggleBucketTag('flows', fl)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Multi-Filter Slide-Over Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs animate-fade-in"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            className="flex h-full w-full max-w-md flex-col border-l border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#161618]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4 dark:border-neutral-800">
              <h3 className="text-base font-semibold text-neutral-950 dark:text-white">
                Filter Library
              </h3>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-full p-1.5 text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
                aria-label="Close filters"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
              <div>
                <p className="mb-2.5 text-xs font-semibold tracking-wider text-neutral-500 uppercase dark:text-neutral-400">
                  Scope
                </p>
                <div className="flex flex-wrap gap-2">
                  {SCOPES.map((s) => (
                    <button
                      key={s.value}
                      type="button"
                      onClick={() => onUpdateFilters((p) => ({ ...p, scope: s.value }))}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                        filters.scope === s.value
                          ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                          : 'border border-neutral-200 text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2.5 text-xs font-semibold tracking-wider text-neutral-500 uppercase dark:text-neutral-400">
                  Platform
                </p>
                <div className="flex flex-wrap gap-2">
                  {PLATFORMS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => onUpdateFilters((prev) => ({ ...prev, platform: p }))}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                        filters.platform === p
                          ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                          : 'border border-neutral-200 text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <FilterSection
                title="Categories"
                options={taxonomy.categories}
                selected={filters.categories}
                onToggle={(tag) => toggleBucketTag('categories', tag)}
              />
              <FilterSection
                title="Screen Types"
                options={taxonomy.screenTypes}
                selected={filters.screenTypes}
                onToggle={(tag) => toggleBucketTag('screenTypes', tag)}
              />
              <FilterSection
                title="UI Elements"
                options={taxonomy.uiElements}
                selected={filters.uiElements}
                onToggle={(tag) => toggleBucketTag('uiElements', tag)}
              />
              <FilterSection
                title="Flows"
                options={taxonomy.flows}
                selected={filters.flows}
                onToggle={(tag) => toggleBucketTag('flows', tag)}
              />
            </div>

            <div className="flex items-center justify-between border-t border-neutral-200 px-6 py-4 dark:border-neutral-800">
              <button
                type="button"
                onClick={onResetFilters}
                className="text-sm font-medium text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
              >
                Clear all
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-full bg-neutral-900 px-5 py-2 text-sm font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                Show {totalResults} {totalResults === 1 ? 'result' : 'results'}
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-neutral-200/80 px-3 py-1 text-xs font-medium text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200">
      {label}
      <button
        type="button"
        onClick={onRemove}
        className="rounded-full p-0.5 hover:bg-neutral-300 dark:hover:bg-neutral-700"
        aria-label={`Remove ${label}`}
      >
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

function FilterSection({
  title,
  options,
  selected,
  onToggle,
}: {
  title: string;
  options: string[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <div>
      <p className="mb-2.5 text-xs font-semibold tracking-wider text-neutral-500 uppercase dark:text-neutral-400">
        {title}
      </p>
      <div className="flex flex-wrap gap-2">
        {options.map((item) => {
          const active = selected.includes(item);
          return (
            <button
              key={item}
              type="button"
              onClick={() => onToggle(item)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                  : 'border border-neutral-200 text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800'
              }`}
            >
              {item}
            </button>
          );
        })}
      </div>
    </div>
  );
}
