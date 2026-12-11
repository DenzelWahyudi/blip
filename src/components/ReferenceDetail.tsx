import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  ExternalLink,
  Link2,
  Sparkles,
} from 'lucide-react';
import type { DesignReference, PlatformKind, ScreenItem } from '../types/library';
import { assetUrl, makeScreenKey } from '../lib/libraryApi';

interface ReferenceDetailProps {
  reference: DesignReference;
  isReferenceSaved: boolean;
  savedScreenKeys: string[];
  onBack: () => void;
  onToggleSaveReference: (id: string) => void;
  onToggleSaveScreen: (referenceId: string, screenId: string) => void;
  onOpenLightbox: (screens: ScreenItem[], index: number) => void;
}

type DetailTab = 'screens' | 'uiElements' | 'flows';

export function ReferenceDetail({
  reference,
  isReferenceSaved,
  savedScreenKeys,
  onBack,
  onToggleSaveReference,
  onToggleSaveScreen,
  onOpenLightbox,
}: ReferenceDetailProps) {
  const [selectedPlatform, setSelectedPlatform] = useState<'All' | PlatformKind>('All');
  const [activeTab, setActiveTab] = useState<DetailTab>('screens');
  const [selectedScreenType, setSelectedScreenType] = useState<string>('All');
  const [selectedUiElement, setSelectedUiElement] = useState<string>('All');
  const [highlightsOnly, setHighlightsOnly] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const availablePlatforms = useMemo(() => {
    const set = new Set<PlatformKind>(reference.platforms);
    for (const s of reference.screens) set.add(s.platform);
    return Array.from(set);
  }, [reference]);

  const availableScreenTypes = useMemo(() => {
    const set = new Set<string>();
    for (const s of reference.screens) {
      for (const t of s.screenTypes) set.add(t);
    }
    return Array.from(set);
  }, [reference]);

  const uiElementCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of reference.screens) {
      for (const el of s.uiElements) {
        map.set(el, (map.get(el) ?? 0) + 1);
      }
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [reference]);

  const filteredScreens = useMemo(() => {
    return reference.screens.filter((screen) => {
      if (selectedPlatform !== 'All' && screen.platform !== selectedPlatform) return false;
      if (highlightsOnly && !screen.highlighted) return false;
      if (selectedScreenType !== 'All' && !screen.screenTypes.includes(selectedScreenType)) {
        return false;
      }
      if (
        activeTab === 'uiElements' &&
        selectedUiElement !== 'All' &&
        !screen.uiElements.includes(selectedUiElement)
      ) {
        return false;
      }
      return true;
    });
  }, [reference.screens, selectedPlatform, highlightsOnly, selectedScreenType, activeTab, selectedUiElement]);

  const screensByFlowTag = useMemo(() => {
    const grouped = new Map<string, ScreenItem[]>();
    for (const screen of filteredScreens) {
      const label = screen.flow?.trim() || 'Other Screens';
      const arr = grouped.get(label) ?? [];
      arr.push(screen);
      grouped.set(label, arr);
    }
    return Array.from(grouped.entries());
  }, [filteredScreens]);

  const handleCopyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <main className="mx-auto max-w-[1440px] px-4 pt-6 pb-20 sm:px-6 lg:px-8 animate-fade-in">
      {/* Back Button */}
      <button
        type="button"
        onClick={onBack}
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-neutral-500 transition-colors hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to library
      </button>

      {/* Hero Header (3.png inspired) */}
      <div className="space-y-6">
        <div className="flex flex-col gap-5">
          {reference.iconUrl ? (
            <img
              src={assetUrl(reference.iconUrl)}
              alt={`${reference.name} icon`}
              className="h-18 w-18 rounded-2xl border border-neutral-200 bg-white object-cover shadow-md sm:h-20 sm:w-20 dark:border-neutral-800 dark:bg-neutral-900"
            />
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-neutral-800 text-2xl font-bold text-white">
              {reference.name.slice(0, 1).toUpperCase()}
            </div>
          )}

          <div>
            <h1 className="text-2xl font-bold tracking-tight text-neutral-950 sm:text-4xl dark:text-white">
              {reference.name} —
              <span className="block font-semibold text-neutral-700 dark:text-neutral-200">
                {reference.tagline}
              </span>
            </h1>
          </div>
        </div>

        {/* Metadata Row */}
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3 text-sm">
          <div>
            <span className="block text-xs text-neutral-500 dark:text-neutral-400">Type</span>
            <span className="font-semibold text-neutral-900 dark:text-white">
              {reference.kind}
            </span>
          </div>
          {reference.categories.length > 0 && (
            <div>
              <span className="block text-xs text-neutral-500 dark:text-neutral-400">
                Categories
              </span>
              <span className="font-semibold text-neutral-900 dark:text-white">
                {reference.categories.join(', ')}
              </span>
            </div>
          )}
          {reference.url && (
            <div>
              <span className="block text-xs text-neutral-500 dark:text-neutral-400">
                Website
              </span>
              <a
                href={reference.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-neutral-900 hover:underline dark:text-white"
              >
                {reference.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}
        </div>

        {/* Platform Switcher + Save & Copy Controls */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center rounded-full border border-neutral-200 bg-neutral-100 p-1 dark:border-neutral-800 dark:bg-[#1a1a1d]">
            <button
              type="button"
              onClick={() => setSelectedPlatform('All')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                selectedPlatform === 'All'
                  ? 'bg-neutral-900 text-white dark:bg-neutral-700 dark:text-white'
                  : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
              }`}
            >
              All
            </button>
            {availablePlatforms.map((platform) => (
              <button
                key={platform}
                type="button"
                onClick={() => setSelectedPlatform(platform)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  selectedPlatform === platform
                    ? 'bg-neutral-900 text-white dark:bg-neutral-700 dark:text-white'
                    : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                }`}
              >
                {platform}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onToggleSaveReference(reference.id)}
            className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold transition-colors ${
              isReferenceSaved
                ? 'border border-neutral-300 bg-neutral-200 text-neutral-950 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white'
                : 'bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200'
            }`}
          >
            <Bookmark className={`h-4 w-4 ${isReferenceSaved ? 'fill-current' : ''}`} />
            {isReferenceSaved ? 'Saved' : 'Save'}
          </button>

          <button
            type="button"
            onClick={handleCopyShareUrl}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-neutral-200 px-3.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
            title="Copy page link"
          >
            {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Link2 className="h-3.5 w-3.5" />}
            {copiedLink ? 'Copied' : 'Copy link'}
          </button>
        </div>
      </div>

      {/* Sub-navigation Toolbar */}
      <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200/80 pb-3 dark:border-neutral-800/80">
        <div className="flex flex-wrap items-center gap-6">
          {(
            [
              { id: 'screens', label: 'Screens' },
              { id: 'uiElements', label: 'UI Elements' },
              { id: 'flows', label: 'Flows' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative py-1.5 text-sm font-semibold transition-colors ${
                  active
                    ? 'text-neutral-950 dark:text-white'
                    : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
                }`}
              >
                {tab.label}
                {active && (
                  <span className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-neutral-950 dark:bg-white" />
                )}
              </button>
            );
          })}

          {availableScreenTypes.length > 0 && (
            <select
              value={selectedScreenType}
              onChange={(e) => setSelectedScreenType(e.target.value)}
              aria-label="Filter by screen type"
              className="rounded-full border border-neutral-200 bg-white px-3 py-1 text-xs font-medium text-neutral-800 outline-none dark:border-neutral-800 dark:bg-[#1c1c1e] dark:text-neutral-200"
            >
              <option value="All">All screen types</option>
              {availableScreenTypes.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setHighlightsOnly((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              highlightsOnly
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                : 'border-neutral-200 text-neutral-600 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-800'
            }`}
          >
            <Sparkles className="h-3 w-3" />
            Highlights
          </button>
        </div>

        <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
          Showing {filteredScreens.length} {filteredScreens.length === 1 ? 'screen' : 'screens'}
        </p>
      </div>

      {/* UI Elements Filter Strip */}
      {activeTab === 'uiElements' && uiElementCounts.length > 0 && (
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedUiElement('All')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              selectedUiElement === 'All'
                ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                : 'border border-neutral-200 text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800'
            }`}
          >
            All Elements
          </button>
          {uiElementCounts.map(([el, count]) => (
            <button
              key={el}
              type="button"
              onClick={() => setSelectedUiElement(el)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                selectedUiElement === el
                  ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                  : 'border border-neutral-200 text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800'
              }`}
            >
              {el} ({count})
            </button>
          ))}
        </div>
      )}

      {/* Flows Tab View */}
      {activeTab === 'flows' && (
        <div className="mt-8 space-y-10">
          {reference.flowGroups.length > 0 && (
            <div className="space-y-6">
              <h2 className="text-sm font-semibold tracking-wide text-neutral-500 uppercase dark:text-neutral-400">
                Curated Flow Sequences
              </h2>
              {reference.flowGroups.map((group) => {
                const orderedScreens = group.screenIds
                  .map((id) => reference.screens.find((s) => s.id === id))
                  .filter((s): s is ScreenItem => Boolean(s));

                if (orderedScreens.length === 0) return null;

                return (
                  <div
                    key={group.id}
                    className="rounded-2xl border border-neutral-200 bg-neutral-50/70 p-5 dark:border-neutral-800 dark:bg-[#171719]"
                  >
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <h3 className="text-base font-semibold text-neutral-950 dark:text-white">
                            {group.name}
                          </h3>
                          {group.flowCategory && (
                            <span className="rounded-full bg-neutral-200 px-2.5 py-0.5 text-[11px] font-medium text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                              {group.flowCategory}
                            </span>
                          )}
                        </div>
                        {group.description && (
                          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                            {group.description}
                          </p>
                        )}
                      </div>
                      <span className="text-xs text-neutral-500 dark:text-neutral-400">
                        {orderedScreens.length} steps
                      </span>
                    </div>

                    <div className="flex gap-4 overflow-x-auto pb-2">
                      {orderedScreens.map((screen, idx) => (
                        <div key={screen.id} className="flex shrink-0 items-center gap-3">
                          <button
                            type="button"
                            onClick={() => onOpenLightbox(orderedScreens, idx)}
                            className="group w-64 overflow-hidden rounded-xl border border-neutral-200 bg-white text-left transition-colors hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#1e1e21] dark:hover:border-neutral-600"
                          >
                            <div className="flex aspect-[16/10] items-center justify-center bg-neutral-100 p-2 dark:bg-[#131315]">
                              <img
                                src={assetUrl(screen.imageUrl)}
                                alt={screen.title}
                                className="h-full w-full rounded object-cover object-top"
                              />
                            </div>
                            <div className="p-2.5">
                              <span className="text-[11px] font-semibold text-neutral-400">
                                Step {idx + 1}
                              </span>
                              <p className="truncate text-xs font-medium text-neutral-900 dark:text-white">
                                {screen.title}
                              </p>
                            </div>
                          </button>
                          {idx < orderedScreens.length - 1 && (
                            <ArrowRight className="h-4 w-4 shrink-0 text-neutral-400" />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Grouped by flow tag */}
          <div className="space-y-8">
            {screensByFlowTag.map(([flowName, screens]) => (
              <div key={flowName} className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-neutral-950 dark:text-white">
                    {flowName}
                  </h3>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400">
                    {screens.length} {screens.length === 1 ? 'screen' : 'screens'}
                  </span>
                </div>
                <ScreenGalleryGrid
                  screens={screens}
                  referenceId={reference.id}
                  savedScreenKeys={savedScreenKeys}
                  onToggleSaveScreen={onToggleSaveScreen}
                  onOpenLightbox={(idx) => onOpenLightbox(screens, idx)}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Screens / UI Elements 2-Column Gallery (4.png inspired) */}
      {activeTab !== 'flows' && (
        <div className="mt-8">
          <ScreenGalleryGrid
            screens={filteredScreens}
            referenceId={reference.id}
            savedScreenKeys={savedScreenKeys}
            onToggleSaveScreen={onToggleSaveScreen}
            onOpenLightbox={(idx) => onOpenLightbox(filteredScreens, idx)}
          />
        </div>
      )}
    </main>
  );
}

function ScreenGalleryGrid({
  screens,
  referenceId,
  savedScreenKeys,
  onToggleSaveScreen,
  onOpenLightbox,
}: {
  screens: ScreenItem[];
  referenceId: string;
  savedScreenKeys: string[];
  onToggleSaveScreen: (referenceId: string, screenId: string) => void;
  onOpenLightbox: (index: number) => void;
}) {
  if (screens.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-neutral-300 py-14 text-center text-sm text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
        No screens match the selected filters.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      {screens.map((screen, index) => {
        const key = makeScreenKey(referenceId, screen.id);
        const isSaved = savedScreenKeys.includes(key);
        const isMobile =
          screen.viewport === 'mobile' ||
          screen.platform === 'iOS' ||
          screen.platform === 'Android';

        return (
          <div key={screen.id} className="group flex flex-col">
            <div
              role="button"
              tabIndex={0}
              onClick={() => onOpenLightbox(index)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenLightbox(index);
                }
              }}
              className="relative flex aspect-[16/10] w-full items-center justify-center overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-100 p-4 transition-all duration-200 group-hover:border-neutral-300 dark:border-neutral-800/90 dark:bg-[#1a1a1c] dark:group-hover:border-neutral-700"
            >
              {screen.highlighted && (
                <span className="absolute top-3 left-3 z-10 rounded-full bg-neutral-900/80 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
                  Highlight
                </span>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSaveScreen(referenceId, screen.id);
                }}
                aria-label={isSaved ? 'Remove screen bookmark' : 'Bookmark screen'}
                className={`absolute top-3 right-3 z-10 flex h-8 w-8 items-center justify-center rounded-full border transition-all ${
                  isSaved
                    ? 'border-neutral-900 bg-neutral-900 text-white opacity-100 dark:border-white dark:bg-white dark:text-neutral-950'
                    : 'border-white/15 bg-black/55 text-white opacity-0 backdrop-blur-xs group-hover:opacity-100 hover:bg-black/75'
                }`}
              >
                <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
              </button>

              <img
                src={assetUrl(screen.imageUrl)}
                alt={screen.title}
                loading="lazy"
                className={`transition-transform duration-300 group-hover:scale-[1.015] ${
                  isMobile
                    ? 'h-full w-auto max-w-[55%] rounded-xl object-contain shadow-2xl'
                    : 'h-full w-full rounded-lg object-cover object-top shadow-lg'
                }`}
              />
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2 px-1">
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => onOpenLightbox(index)}
                  className="block max-w-full truncate text-left text-sm font-medium text-neutral-900 hover:underline dark:text-neutral-100"
                >
                  {screen.title}
                </button>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {screen.screenTypes.map((st) => (
                    <span
                      key={st}
                      className="rounded-md bg-neutral-200/70 px-2 py-0.5 text-[11px] text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                    >
                      {st}
                    </span>
                  ))}
                  {screen.flow && (
                    <span className="rounded-md border border-neutral-200 px-2 py-0.5 text-[11px] text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                      {screen.flow}
                    </span>
                  )}
                </div>
              </div>
              <span className="shrink-0 rounded-md border border-neutral-200 px-2 py-0.5 text-[11px] font-medium text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                {screen.platform}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
