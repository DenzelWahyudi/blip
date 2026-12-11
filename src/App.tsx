import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { DesignReference, LibraryData, ScreenItem } from './types/library';
import {
  applyTheme,
  countActiveTaxonomyFilters,
  DEFAULT_FILTERS,
  fetchLibraryData,
  filterReferences,
  getStoredTheme,
  loadSavedState,
  makeScreenKey,
  persistSavedState,
} from './lib/libraryApi';
import type { ActiveFilters, SavedState } from './lib/libraryApi';
import { Navbar } from './components/Navbar';
import { TaxonomyMatrix } from './components/TaxonomyMatrix';
import { FilterToolbar } from './components/FilterToolbar';
import { ReferenceGrid } from './components/ReferenceGrid';
import { ReferenceDetail } from './components/ReferenceDetail';
import { ScreenLightbox } from './components/ScreenLightbox';
import { SearchModal } from './components/SearchModal';
import { SavedDrawer } from './components/SavedDrawer';

const DevAdminPage = import.meta.env.DEV ? lazy(() => import('./admin/AdminPage')) : null;

type ParsedRoute =
  | { view: 'home' }
  | { view: 'detail'; slug: string }
  | { view: 'admin' }
  | { view: 'notFound' };

function parseLocationPath(pathname: string): ParsedRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/') return { view: 'home' };
  if (clean === '/admin') {
    return import.meta.env.DEV ? { view: 'admin' } : { view: 'notFound' };
  }
  if (clean.startsWith('/app/')) {
    const slug = decodeURIComponent(clean.slice('/app/'.length));
    if (slug) return { view: 'detail', slug };
  }
  return { view: 'notFound' };
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);
  const [library, setLibrary] = useState<LibraryData | null>(null);
  const [loadError, setLoadError] = useState('');
  const [filters, setFilters] = useState<ActiveFilters>(DEFAULT_FILTERS);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => getStoredTheme());
  const [savedState, setSavedState] = useState<SavedState>(() => loadSavedState());

  const [searchOpen, setSearchOpen] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const [lightboxState, setLightboxState] = useState<{
    ref: DesignReference;
    screens: ScreenItem[];
    index: number;
  } | null>(null);

  const navigate = useCallback((to: string) => {
    if (window.location.pathname !== to) {
      window.history.pushState({}, '', to);
      setPathname(to);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname);
      setLightboxState(null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    let active = true;
    fetchLibraryData(import.meta.env.DEV)
      .then((data) => {
        if (active) setLibrary(data);
      })
      .catch((err: unknown) => {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load library.');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const route = useMemo(() => parseLocationPath(pathname), [pathname]);

  const activeReference = useMemo(() => {
    if (route.view !== 'detail' || !library) return undefined;
    return library.references.find((r) => r.slug === route.slug);
  }, [library, route]);

  const filteredReferences = useMemo(() => {
    if (!library) return [];
    return filterReferences(library.references, filters);
  }, [library, filters]);

  const toggleSaveReference = useCallback((refId: string) => {
    setSavedState((prev) => {
      const exists = prev.referenceIds.includes(refId);
      const next: SavedState = {
        ...prev,
        referenceIds: exists
          ? prev.referenceIds.filter((id) => id !== refId)
          : [refId, ...prev.referenceIds],
      };
      persistSavedState(next);
      return next;
    });
  }, []);

  const toggleSaveScreen = useCallback((referenceId: string, screenId: string) => {
    const key = makeScreenKey(referenceId, screenId);
    setSavedState((prev) => {
      const exists = prev.screenKeys.includes(key);
      const next: SavedState = {
        ...prev,
        screenKeys: exists
          ? prev.screenKeys.filter((k) => k !== key)
          : [key, ...prev.screenKeys],
      };
      persistSavedState(next);
      return next;
    });
  }, []);

  const toggleTaxonomyTag = useCallback(
    (bucket: 'categories' | 'screenTypes' | 'uiElements' | 'flows', value: string) => {
      setFilters((prev) => {
        const exists = prev[bucket].includes(value);
        return {
          ...prev,
          [bucket]: exists
            ? prev[bucket].filter((item) => item !== value)
            : [...prev[bucket], value],
        };
      });
    },
    [],
  );

  const savedTotalCount = savedState.referenceIds.length + savedState.screenKeys.length;
  const hasActiveFilters = countActiveTaxonomyFilters(filters) > 0 || Boolean(filters.query) || filters.scope !== 'All';

  const handleOpenScreenFromExternal = useCallback(
    (ref: DesignReference, screen: ScreenItem) => {
      navigate(`/app/${encodeURIComponent(ref.slug)}`);
      const idx = Math.max(
        0,
        ref.screens.findIndex((s) => s.id === screen.id),
      );
      setLightboxState({ ref, screens: ref.screens, index: idx });
    },
    [navigate],
  );

  return (
    <div className="min-h-screen bg-[#fafafa] text-neutral-900 dark:bg-[#111111] dark:text-neutral-100">
      <Navbar
        scope={filters.scope}
        onScopeChange={(scope) => {
          setFilters((prev) => ({ ...prev, scope }));
          if (route.view !== 'home') navigate('/');
        }}
        onNavigateHome={() => {
          navigate('/');
        }}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenSaved={() => setSavedOpen(true)}
        savedCount={savedTotalCount}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        searchQuery={filters.query}
        isAdminRoute={route.view === 'admin'}
        onNavigateAdmin={
          import.meta.env.DEV
            ? () => navigate(route.view === 'admin' ? '/' : '/admin')
            : undefined
        }
      />

      {route.view === 'admin' && import.meta.env.DEV && DevAdminPage ? (
        <Suspense
          fallback={
            <div className="flex min-h-[70vh] items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-neutral-400" />
            </div>
          }
        >
          <DevAdminPage
            onBackToSite={() => {
              void fetchLibraryData(true).then(setLibrary).catch(() => undefined);
              navigate('/');
            }}
            onLibraryChanged={(nextLib) => setLibrary(nextLib)}
          />
        </Suspense>
      ) : loadError ? (
        <div className="mx-auto max-w-xl px-4 py-20 text-center">
          <h1 className="text-lg font-bold text-red-500">Failed to load library</h1>
          <p className="mt-2 text-sm text-neutral-500">{loadError}</p>
        </div>
      ) : !library ? (
        <div className="flex min-h-[70vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-neutral-400" />
        </div>
      ) : route.view === 'home' ? (
        <main>
          <TaxonomyMatrix
            taxonomy={library.taxonomy}
            filters={filters}
            onToggleTag={toggleTaxonomyTag}
          />
          <FilterToolbar
            filters={filters}
            taxonomy={library.taxonomy}
            totalResults={filteredReferences.length}
            onUpdateFilters={setFilters}
            onResetFilters={() => setFilters(DEFAULT_FILTERS)}
          />
          <ReferenceGrid
            references={filteredReferences}
            savedReferenceIds={savedState.referenceIds}
            onToggleSaveReference={toggleSaveReference}
            onOpenReference={(slug) => navigate(`/app/${encodeURIComponent(slug)}`)}
            onResetFilters={() => setFilters(DEFAULT_FILTERS)}
            hasActiveFilters={hasActiveFilters}
          />
        </main>
      ) : route.view === 'detail' && activeReference ? (
        <ReferenceDetail
          reference={activeReference}
          isReferenceSaved={savedState.referenceIds.includes(activeReference.id)}
          savedScreenKeys={savedState.screenKeys}
          onBack={() => navigate('/')}
          onToggleSaveReference={toggleSaveReference}
          onToggleSaveScreen={toggleSaveScreen}
          onOpenLightbox={(screens, index) =>
            setLightboxState({ ref: activeReference, screens, index })
          }
        />
      ) : (
        <div className="mx-auto max-w-xl px-4 py-24 text-center">
          <h1 className="text-2xl font-bold text-neutral-950 dark:text-white">
            Page not found
          </h1>
          <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
            The design reference or page you requested does not exist.
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-6 rounded-full bg-neutral-900 px-5 py-2 text-sm font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            Browse all references
          </button>
        </div>
      )}

      {/* Global Search Modal */}
      {library && (
        <SearchModal
          open={searchOpen}
          initialQuery={filters.query}
          references={library.references}
          taxonomy={library.taxonomy}
          onClose={() => setSearchOpen(false)}
          onApplySearchQuery={(query) => {
            setFilters((prev) => ({ ...prev, query }));
            if (route.view !== 'home') navigate('/');
          }}
          onSelectReference={(slug) => navigate(`/app/${encodeURIComponent(slug)}`)}
          onSelectScreen={handleOpenScreenFromExternal}
          onSelectTag={(bucket, tag) => {
            setFilters((prev) => ({
              ...prev,
              [bucket]: prev[bucket].includes(tag) ? prev[bucket] : [...prev[bucket], tag],
            }));
            if (route.view !== 'home') navigate('/');
          }}
        />
      )}

      {/* Local Saved Bookmarks Drawer */}
      {library && (
        <SavedDrawer
          open={savedOpen}
          references={library.references}
          savedReferenceIds={savedState.referenceIds}
          savedScreenKeys={savedState.screenKeys}
          onClose={() => setSavedOpen(false)}
          onOpenReference={(slug) => navigate(`/app/${encodeURIComponent(slug)}`)}
          onOpenScreen={handleOpenScreenFromExternal}
          onToggleSaveReference={toggleSaveReference}
          onToggleSaveScreen={toggleSaveScreen}
        />
      )}

      {/* Full-Screen Screen Lightbox */}
      {lightboxState && (
        <ScreenLightbox
          reference={lightboxState.ref}
          screens={lightboxState.screens}
          currentIndex={lightboxState.index}
          savedScreenKeys={savedState.screenKeys}
          onClose={() => setLightboxState(null)}
          onChangeIndex={(nextIndex) =>
            setLightboxState((prev) => (prev ? { ...prev, index: nextIndex } : null))
          }
          onToggleSaveScreen={toggleSaveScreen}
        />
      )}
    </div>
  );
}
