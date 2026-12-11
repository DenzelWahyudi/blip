import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import type { DesignReference, ScreenItem, TaxonomyConfig } from '../types/library';
import { assetUrl } from '../lib/libraryApi';

interface SearchModalProps {
  open: boolean;
  initialQuery: string;
  references: DesignReference[];
  taxonomy: TaxonomyConfig;
  onClose: () => void;
  onApplySearchQuery: (query: string) => void;
  onSelectReference: (slug: string) => void;
  onSelectScreen: (ref: DesignReference, screen: ScreenItem) => void;
  onSelectTag: (
    bucket: 'categories' | 'screenTypes' | 'uiElements' | 'flows',
    tag: string,
  ) => void;
}

export function SearchModal(props: SearchModalProps) {
  if (!props.open) return null;
  return <SearchModalContent {...props} />;
}

function SearchModalContent({
  initialQuery,
  references,
  taxonomy,
  onClose,
  onApplySearchQuery,
  onSelectReference,
  onSelectScreen,
  onSelectTag,
}: SearchModalProps) {
  const [query, setQuery] = useState(initialQuery);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return {
        refs: references.slice(0, 5),
        screens: [] as Array<{ ref: DesignReference; screen: ScreenItem }>,
        tags: [] as Array<{
          bucket: 'categories' | 'screenTypes' | 'uiElements' | 'flows';
          label: string;
          tag: string;
        }>,
      };
    }

    const refs = references
      .filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.tagline.toLowerCase().includes(q) ||
          r.categories.some((c) => c.toLowerCase().includes(q)),
      )
      .slice(0, 6);

    const screens: Array<{ ref: DesignReference; screen: ScreenItem }> = [];
    for (const r of references) {
      for (const s of r.screens) {
        const hay = `${s.title} ${s.screenTypes.join(' ')} ${s.uiElements.join(' ')} ${s.flow ?? ''}`.toLowerCase();
        if (hay.includes(q)) {
          screens.push({ ref: r, screen: s });
          if (screens.length >= 6) break;
        }
      }
      if (screens.length >= 6) break;
    }

    const tags: Array<{
      bucket: 'categories' | 'screenTypes' | 'uiElements' | 'flows';
      label: string;
      tag: string;
    }> = [];
    const buckets: Array<{
      bucket: 'categories' | 'screenTypes' | 'uiElements' | 'flows';
      label: string;
      values: string[];
    }> = [
      { bucket: 'categories', label: 'Category', values: taxonomy.categories },
      { bucket: 'screenTypes', label: 'Screen', values: taxonomy.screenTypes },
      { bucket: 'uiElements', label: 'UI Element', values: taxonomy.uiElements },
      { bucket: 'flows', label: 'Flow', values: taxonomy.flows },
    ];
    for (const b of buckets) {
      for (const v of b.values) {
        if (v.toLowerCase().includes(q)) {
          tags.push({ bucket: b.bucket, label: b.label, tag: v });
        }
      }
    }

    return { refs, screens, tags: tags.slice(0, 8) };
  }, [query, references, taxonomy]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 px-4 pt-16 backdrop-blur-xs animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl animate-slide-up dark:border-neutral-800 dark:bg-[#171719]"
        onClick={(e) => e.stopPropagation()}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onApplySearchQuery(query);
            onClose();
          }}
          className="flex items-center gap-3 border-b border-neutral-200 px-4 py-3.5 dark:border-neutral-800"
        >
          <Search className="h-4 w-4 shrink-0 text-neutral-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search apps, sites, screens, UI elements, or flows..."
            className="w-full bg-transparent text-sm text-neutral-950 placeholder-neutral-400 outline-none dark:text-white"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                onApplySearchQuery('');
              }}
              className="rounded-full p-1 text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </form>

        <div className="max-h-[68vh] space-y-5 overflow-y-auto p-4">
          {results.tags.length > 0 && (
            <div>
              <p className="mb-2 px-1 text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                Tags
              </p>
              <div className="flex flex-wrap gap-1.5">
                {results.tags.map((item) => (
                  <button
                    key={`${item.bucket}-${item.tag}`}
                    type="button"
                    onClick={() => {
                      onSelectTag(item.bucket, item.tag);
                      onClose();
                    }}
                    className="rounded-full border border-neutral-200 px-3 py-1 text-xs font-medium text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
                  >
                    <span className="mr-1 text-neutral-400">{item.label}:</span>
                    {item.tag}
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.refs.length > 0 && (
            <div>
              <p className="mb-2 px-1 text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                {query ? 'Matching Apps & Sites' : 'Recent Apps & Sites'}
              </p>
              <div className="space-y-1">
                {results.refs.map((ref) => (
                  <button
                    key={ref.id}
                    type="button"
                    onClick={() => {
                      onSelectReference(ref.slug);
                      onClose();
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-800/80"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <img
                        src={assetUrl(ref.iconUrl)}
                        alt={ref.name}
                        className="h-9 w-9 shrink-0 rounded-lg border border-neutral-200 bg-white object-cover dark:border-neutral-700"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-neutral-950 dark:text-white">
                          {ref.name}
                        </p>
                        <p className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                          {ref.tagline}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-neutral-400" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.screens.length > 0 && (
            <div>
              <p className="mb-2 px-1 text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                Matching Screens
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {results.screens.map(({ ref, screen }) => (
                  <button
                    key={screen.id}
                    type="button"
                    onClick={() => {
                      onSelectScreen(ref, screen);
                      onClose();
                    }}
                    className="flex items-center gap-3 rounded-xl border border-neutral-200 p-2 text-left transition-colors hover:bg-neutral-100 dark:border-neutral-800 dark:hover:bg-neutral-800/80"
                  >
                    <img
                      src={assetUrl(screen.imageUrl)}
                      alt={screen.title}
                      className="h-12 w-16 shrink-0 rounded-md object-cover object-top"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-neutral-900 dark:text-white">
                        {screen.title}
                      </p>
                      <p className="truncate text-[11px] text-neutral-500 dark:text-neutral-400">
                        {ref.name} · {screen.platform}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {query &&
            results.refs.length === 0 &&
            results.screens.length === 0 &&
            results.tags.length === 0 && (
              <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                No direct matches for &ldquo;{query}&rdquo;. Press Enter to filter the main grid.
              </p>
            )}
        </div>
      </div>
    </div>
  );
}
