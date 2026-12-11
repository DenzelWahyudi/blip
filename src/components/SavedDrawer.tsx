import { useState } from 'react';
import { Bookmark, Trash2, X } from 'lucide-react';
import type { DesignReference, ScreenItem } from '../types/library';
import { assetUrl, makeScreenKey } from '../lib/libraryApi';

interface SavedDrawerProps {
  open: boolean;
  references: DesignReference[];
  savedReferenceIds: string[];
  savedScreenKeys: string[];
  onClose: () => void;
  onOpenReference: (slug: string) => void;
  onOpenScreen: (ref: DesignReference, screen: ScreenItem) => void;
  onToggleSaveReference: (id: string) => void;
  onToggleSaveScreen: (referenceId: string, screenId: string) => void;
}

export function SavedDrawer({
  open,
  references,
  savedReferenceIds,
  savedScreenKeys,
  onClose,
  onOpenReference,
  onOpenScreen,
  onToggleSaveReference,
  onToggleSaveScreen,
}: SavedDrawerProps) {
  const [tab, setTab] = useState<'apps' | 'screens'>('apps');

  if (!open) return null;

  const savedRefs = references.filter((r) => savedReferenceIds.includes(r.id));
  const savedScreens: Array<{ ref: DesignReference; screen: ScreenItem }> = [];
  for (const r of references) {
    for (const s of r.screens) {
      if (savedScreenKeys.includes(makeScreenKey(r.id, s.id))) {
        savedScreens.push({ ref: r, screen: s });
      }
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs animate-fade-in"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-md flex-col border-l border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#161618]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4 dark:border-neutral-800">
          <div>
            <h2 className="text-base font-semibold text-neutral-950 dark:text-white">
              Saved Bookmarks
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Stored locally in your browser — no account needed.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
            aria-label="Close saved drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-2 border-b border-neutral-200 px-6 py-3 dark:border-neutral-800">
          <button
            type="button"
            onClick={() => setTab('apps')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'apps'
                ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
            }`}
          >
            Apps & Sites ({savedRefs.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('screens')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'screens'
                ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
            }`}
          >
            Screens ({savedScreens.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'apps' &&
            (savedRefs.length === 0 ? (
              <EmptySaved label="No saved apps or sites yet." />
            ) : (
              <div className="space-y-3">
                {savedRefs.map((ref) => (
                  <div
                    key={ref.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200 p-3 dark:border-neutral-800"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onOpenReference(ref.slug);
                        onClose();
                      }}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <img
                        src={assetUrl(ref.iconUrl)}
                        alt={ref.name}
                        className="h-10 w-10 shrink-0 rounded-xl bg-white object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-neutral-950 dark:text-white">
                          {ref.name}
                        </p>
                        <p className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                          {ref.screens.length} screens
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleSaveReference(ref.id)}
                      className="rounded-lg p-2 text-neutral-400 hover:bg-neutral-100 hover:text-red-500 dark:hover:bg-neutral-800"
                      title="Remove"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            ))}

          {tab === 'screens' &&
            (savedScreens.length === 0 ? (
              <EmptySaved label="No saved screens yet." />
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {savedScreens.map(({ ref, screen }) => (
                  <div
                    key={makeScreenKey(ref.id, screen.id)}
                    className="overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onOpenScreen(ref, screen);
                        onClose();
                      }}
                      className="block w-full bg-neutral-100 p-2 dark:bg-[#111113]"
                    >
                      <img
                        src={assetUrl(screen.imageUrl)}
                        alt={screen.title}
                        className="aspect-[16/10] w-full rounded object-cover object-top"
                      />
                    </button>
                    <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-neutral-900 dark:text-white">
                          {screen.title}
                        </p>
                        <p className="truncate text-[11px] text-neutral-500 dark:text-neutral-400">
                          {ref.name}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleSaveScreen(ref.id, screen.id)}
                        className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-red-500 dark:hover:bg-neutral-800"
                        title="Remove"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ))}
        </div>
      </aside>
    </div>
  );
}

function EmptySaved({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <Bookmark className="mb-3 h-8 w-8 text-neutral-400" />
      <p className="text-sm font-medium text-neutral-600 dark:text-neutral-400">{label}</p>
      <p className="mt-1 text-xs text-neutral-400 dark:text-neutral-500">
        Click the bookmark button on any card or screen to save it here.
      </p>
    </div>
  );
}
