import type { MouseEvent } from 'react';
import { Bookmark, Layers } from 'lucide-react';
import type { DesignReference } from '../types/library';
import { assetUrl, getFeaturedScreen } from '../lib/libraryApi';

interface ReferenceGridProps {
  references: DesignReference[];
  savedReferenceIds: string[];
  onToggleSaveReference: (id: string) => void;
  onOpenReference: (slug: string) => void;
  onResetFilters: () => void;
  hasActiveFilters: boolean;
}

export function ReferenceGrid({
  references,
  savedReferenceIds,
  onToggleSaveReference,
  onOpenReference,
  onResetFilters,
  hasActiveFilters,
}: ReferenceGridProps) {
  const handleReferenceLinkClick = (
    e: MouseEvent<HTMLAnchorElement>,
    slug: string,
  ) => {
    if (
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey
    ) {
      return;
    }
    e.preventDefault();
    onOpenReference(slug);
  };

  if (references.length === 0) {
    return (
      <section className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-300 bg-neutral-50/70 px-6 py-16 text-center dark:border-neutral-800 dark:bg-[#161618]">
          <Layers className="mb-3 h-10 w-10 text-neutral-400" />
          <h3 className="text-lg font-semibold text-neutral-900 dark:text-white">
            No matching design references
          </h3>
          <p className="mt-1 max-w-md text-sm text-neutral-500 dark:text-neutral-400">
            {hasActiveFilters
              ? 'Try clearing one or more filters or adjusting your search query.'
              : 'The library has no entries yet. Add your first reference in the local Admin dashboard.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-5 rounded-full bg-neutral-900 px-5 py-2 text-sm font-medium text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              Reset all filters
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-[1440px] px-4 pb-16 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-x-6 gap-y-8 md:grid-cols-2 lg:grid-cols-3">
        {references.map((ref) => {
          const preview = getFeaturedScreen(ref);
          const isSaved = savedReferenceIds.includes(ref.id);
          const isMobilePreview =
            preview?.viewport === 'mobile' || preview?.platform === 'iOS';
          const detailHref = `/app/${encodeURIComponent(ref.slug)}`;

          return (
            <article key={ref.id} className="group flex flex-col">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-neutral-200/80 bg-neutral-100 transition-all duration-200 group-hover:border-neutral-300 group-hover:bg-neutral-200/60 dark:border-neutral-800/80 dark:bg-[#1b1b1d] dark:group-hover:border-neutral-700 dark:group-hover:bg-[#222225]">
                {/* Top Badges */}
                <div className="pointer-events-none absolute top-3 left-3 z-10 flex items-center gap-1.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                  <span className="rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-xs">
                    {ref.screens.length} {ref.screens.length === 1 ? 'screen' : 'screens'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleSaveReference(ref.id);
                  }}
                  aria-label={isSaved ? `Remove ${ref.name} from saved` : `Save ${ref.name}`}
                  className={`absolute top-3 right-3 z-10 flex h-8 w-8 items-center justify-center rounded-full border transition-all ${
                    isSaved
                      ? 'border-neutral-900 bg-neutral-900 text-white opacity-100 dark:border-white dark:bg-white dark:text-neutral-950'
                      : 'border-white/15 bg-black/55 text-white opacity-0 backdrop-blur-xs group-hover:opacity-100 hover:bg-black/75'
                  }`}
                >
                  <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
                </button>

                <a
                  href={detailHref}
                  onClick={(e) => handleReferenceLinkClick(e, ref.slug)}
                  aria-label={preview ? undefined : `Open ${ref.name}`}
                  className="flex h-full w-full items-center justify-center rounded-2xl p-5"
                >
                  {preview ? (
                    <img
                      src={assetUrl(preview.imageUrl)}
                      alt={`${ref.name} — ${preview.title}`}
                      loading="lazy"
                      className={`transition-transform duration-300 group-hover:scale-[1.02] ${
                        isMobilePreview
                          ? 'h-full w-auto max-w-[60%] rounded-xl object-contain shadow-2xl'
                          : 'h-full w-full rounded-lg object-cover object-top shadow-xl'
                      }`}
                    />
                  ) : (
                    <div className="text-xs text-neutral-500 dark:text-neutral-400">
                      No preview screen yet
                    </div>
                  )}
                </a>
              </div>

              {/* Meta Row Below Card */}
              <div className="mt-3 flex items-center justify-between gap-3 px-0.5">
                <a
                  href={detailHref}
                  onClick={(e) => handleReferenceLinkClick(e, ref.slug)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  {ref.iconUrl ? (
                    <img
                      src={assetUrl(ref.iconUrl)}
                      alt={`${ref.name} icon`}
                      className="h-10 w-10 shrink-0 rounded-xl border border-neutral-200 bg-white object-cover dark:border-neutral-800 dark:bg-neutral-900"
                    />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-neutral-800 text-sm font-bold text-white">
                      {ref.name.slice(0, 1).toUpperCase()}
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-sm font-semibold text-neutral-950 group-hover:underline dark:text-white">
                        {ref.name}
                      </h3>
                    </div>
                    <p className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                      {ref.tagline}
                    </p>
                  </div>
                </a>

                {ref.platform && (
                  <span className="shrink-0 rounded-md border border-neutral-200 px-2 py-0.5 text-[11px] font-medium text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                    {ref.platform}
                  </span>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
