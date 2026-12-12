import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Camera,
  Check,
  Globe,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  LogOut,
  Monitor,
  Plus,
  Save,
  Smartphone,
  Sparkles,
  Star,
  Tags,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CapturedScreenDraft,
  CaptureMetadataSuggestion,
  DesignReference,
  FlowGroup,
  InteractiveSessionState,
  LibraryData,
  PlatformKind,
  ScreenItem,
  TaxonomyConfig,
  ViewportKind,
} from '../types/library';
import { assetUrl } from '../lib/libraryApi';
import {
  checkAdminAuthStatus,
  clearInteractiveProfile,
  closeInteractiveSession,
  deleteAdminReference,
  fetchAdminLibrary,
  getInteractiveSession,
  loginAdmin,
  logoutAdmin,
  quickCaptureUrl,
  saveAdminReference,
  saveAdminTaxonomy,
  snapInteractiveSession,
  startInteractiveSession,
} from './adminApi';
import { ChangesPanel } from './ChangesPanel';
import { diffDesignReferences, hasNewReferenceChanges } from './referenceDiff';
import { diffTaxonomyBucket, diffTaxonomyConfigs } from './taxonomyDiff';

interface AdminPageProps {
  onBackToSite: () => void;
  onLibraryChanged: (library: LibraryData) => void;
}

const PLATFORMS: PlatformKind[] = ['Web', 'iOS'];

function createEmptyReference(): DesignReference {
  const now = new Date().toISOString();
  return {
    id: '',
    slug: '',
    name: '',
    tagline: '',
    url: '',
    platform: 'Web',
    categories: [],
    iconUrl: '',
    featuredScreenId: undefined,
    featured: false,
    screens: [],
    flowGroups: [],
    createdAt: now,
    updatedAt: now,
  };
}

function slugifyText(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const EXT_TO_IMAGE_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
};
const SUPPORTED_IMAGE_DATA_URL_RE =
  /^data:image\/(png|jpeg|jpg|webp|gif|avif|svg\+xml|x-icon|vnd\.microsoft\.icon)(?:;[^;,]+)*;base64,/i;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

async function readValidatedImageDataUrl(file: File): Promise<string> {
  if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
    throw new Error(`${file.name} must be non-empty and under 20 MB.`);
  }
  const dataUrl = await readFileAsDataUrl(file);
  if (SUPPORTED_IMAGE_DATA_URL_RE.test(dataUrl)) {
    return dataUrl;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const fallbackMime = EXT_TO_IMAGE_MIME[ext];
  if (fallbackMime && dataUrl.startsWith('data:application/octet-stream;base64,')) {
    return dataUrl.replace('data:application/octet-stream;base64,', `data:${fallbackMime};base64,`);
  }
  throw new Error(
    `Unsupported image format for ${file.name}. Use PNG, JPG, WebP, SVG, ICO, GIF, or AVIF.`,
  );
}

function draftToScreenItem(draft: CapturedScreenDraft): ScreenItem {
  return {
    id: `scr-${crypto.randomUUID().slice(0, 8)}`,
    title: draft.title,
    imageUrl: draft.imageUrl,
    platform: draft.platform,
    screenTypes: draft.suggestedScreenTypes,
    uiElements: draft.suggestedUiElements,
    flow: draft.suggestedFlow,
    highlighted: false,
    viewport: draft.viewport,
    sourceUrl: draft.sourceUrl,
    createdAt: new Date().toISOString(),
  };
}

export default function AdminPage({ onBackToSite, onLibraryChanged }: AdminPageProps) {
  const [authLoading, setAuthLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [passwordConfigured, setPasswordConfigured] = useState(true);
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [library, setLibrary] = useState<LibraryData | null>(null);
  const [selectedRefId, setSelectedRefId] = useState<string>('__new__');
  const [draft, setDraft] = useState<DesignReference>(() => createEmptyReference());
  const [formResetKey, setFormResetKey] = useState(0);
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [showTaxonomyPanel, setShowTaxonomyPanel] = useState(false);

  // Capture studio states
  const [captureUrlInput, setCaptureUrlInput] = useState('');
  const [includeMobileCapture, setIncludeMobileCapture] = useState(false);
  const [fullPageCapture, setFullPageCapture] = useState(false);
  const [persistentProfile, setPersistentProfile] = useState(true);
  const [capturingQuick, setCapturingQuick] = useState(false);
  const [interactiveSession, setInteractiveSession] = useState<InteractiveSessionState>({
    active: false,
  });
  const [interactiveBusy, setInteractiveBusy] = useState(false);
  const [customSnapTitle, setCustomSnapTitle] = useState('');

  // Feedback & saving
  const [saving, setSaving] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const showStatus = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    setStatusBanner({ type, text });
  }, []);

  useEffect(() => {
    if (!statusBanner) return;
    const timer = window.setTimeout(() => {
      setStatusBanner(null);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [statusBanner]);

  const loadWorkspace = useCallback(async () => {
    const [lib, session] = await Promise.all([fetchAdminLibrary(), getInteractiveSession()]);
    setLibrary(lib);
    setInteractiveSession(session);
    onLibraryChanged(lib);
  }, [onLibraryChanged]);

  useEffect(() => {
    let active = true;
    checkAdminAuthStatus()
      .then(async (status) => {
        if (!active) return;
        setPasswordConfigured(status.passwordConfigured);
        setAuthenticated(status.authenticated);
        if (status.authenticated) {
          await loadWorkspace();
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Unable to reach local admin server. Ensure `npm run dev` is running locally.',
        );
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadWorkspace]);

  // Poll active browser tab info while interactive session is open
  useEffect(() => {
    if (!authenticated || !interactiveSession.active) return;
    const timer = window.setInterval(() => {
      getInteractiveSession()
        .then((next) => setInteractiveSession(next))
        .catch(() => undefined);
    }, 2500);
    return () => window.clearInterval(timer);
  }, [authenticated, interactiveSession.active]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      await loginAdmin(passwordInput);
      setAuthenticated(true);
      setPasswordInput('');
      await loadWorkspace();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await logoutAdmin().catch(() => undefined);
    setAuthenticated(false);
    setLibrary(null);
  };

  const resetNewReferenceForm = () => {
    setSelectedRefId('__new__');
    setDraft(createEmptyReference());
    setCaptureUrlInput('');
    setCustomSnapTitle('');
    setShowTaxonomyPanel(false);
    setFormResetKey((prev) => prev + 1);
  };

  const selectNewReference = () => {
    resetNewReferenceForm();
    setStatusBanner(null);
  };

  const selectExistingReference = (ref: DesignReference) => {
    setSelectedRefId(ref.id);
    setDraft(structuredClone(ref));
    setCaptureUrlInput(ref.url);
    setShowTaxonomyPanel(false);
    setStatusBanner(null);
  };

  const applyCaptureMetadata = (
    meta: CaptureMetadataSuggestion,
    newScreens: CapturedScreenDraft[],
  ) => {
    const converted = newScreens.map(draftToScreenItem);
    setDraft((prev) => {
      const nextSlug =
        prev.slug || slugifyText(meta.name) || slugifyText(meta.canonicalUrl);
      const alignedScreens = converted.map((s) => ({
        ...s,
        platform: prev.platform,
      }));
      const nextScreens = [...prev.screens, ...alignedScreens];
      const nextCategories =
        prev.categories.length > 0 ? prev.categories : meta.suggestedCategories;

      return {
        ...prev,
        name: prev.name || meta.name,
        slug: nextSlug,
        tagline: prev.tagline || meta.tagline,
        url: prev.url || meta.canonicalUrl,
        categories: nextCategories,
        iconUrl: prev.iconUrl || meta.iconUrl || '',
        featuredScreenId: prev.featuredScreenId || nextScreens[0]?.id,
        screens: nextScreens,
      };
    });
  };

  const handleQuickCapture = async () => {
    const target = captureUrlInput.trim() || draft.url.trim();
    if (!target) {
      showStatus('error', 'Paste a website URL first.');
      return;
    }
    setCapturingQuick(true);
    setStatusBanner(null);
    try {
      const result = await quickCaptureUrl({
        url: target,
        slug: draft.slug || slugifyText(draft.name || target),
        includeMobile: includeMobileCapture,
        fullPage: fullPageCapture,
      });
      applyCaptureMetadata(result.metadata, result.screens);
      showStatus(
        'success',
        `Captured ${result.screens.length} screen(s) and extracted metadata for ${result.metadata.name}. Review and click Save Reference.`,
      );
    } catch (err) {
      showStatus('error', err instanceof Error ? err.message : 'Quick auto-capture failed.');
    } finally {
      setCapturingQuick(false);
    }
  };

  const handleStartInteractive = async () => {
    const target = captureUrlInput.trim() || draft.url.trim();
    if (!target) {
      showStatus('error', 'Paste a website URL before launching the interactive browser.');
      return;
    }
    setInteractiveBusy(true);
    setStatusBanner(null);
    try {
      const state = await startInteractiveSession({
        url: target,
        slug: draft.slug || slugifyText(draft.name || target),
        persistentProfile,
      });
      setInteractiveSession(state);
      showStatus(
        'info',
        'Browser window opened! Log in with your own account or navigate to any screen, then click Snap Desktop / Mobile / Full Page below.',
      );
    } catch (err) {
      showStatus(
        'error',
        err instanceof Error ? err.message : 'Unable to launch interactive browser.',
      );
    } finally {
      setInteractiveBusy(false);
    }
  };

  const handleSnapInteractive = async (viewport: ViewportKind) => {
    setInteractiveBusy(true);
    setStatusBanner(null);
    try {
      const snapped = await snapInteractiveSession({
        slug: draft.slug || slugifyText(draft.name || captureUrlInput || 'site'),
        viewport,
        title: customSnapTitle,
      });
      applyCaptureMetadata(snapped.metadata, [snapped.screen]);
      setCustomSnapTitle('');
      showStatus('success', `Snapped "${snapped.screen.title}" (${viewport}).`);
    } catch (err) {
      showStatus('error', err instanceof Error ? err.message : 'Failed to snap screen.');
    } finally {
      setInteractiveBusy(false);
    }
  };

  const handleCloseInteractive = async () => {
    setInteractiveBusy(true);
    try {
      await closeInteractiveSession();
      setInteractiveSession({ active: false });
      showStatus('info', 'Interactive capture browser closed.');
    } finally {
      setInteractiveBusy(false);
    }
  };

  const handleClearProfile = async () => {
    setInteractiveBusy(true);
    try {
      await clearInteractiveProfile();
      setInteractiveSession({ active: false });
      showStatus('info', 'Cleared saved local login session (.blip-auth).');
    } finally {
      setInteractiveBusy(false);
    }
  };

  const handleUploadIcon = async (file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await readValidatedImageDataUrl(file);
      setDraft((prev) => ({
        ...prev,
        slug: prev.slug || slugifyText(prev.name || prev.url),
        iconUrl: dataUrl,
      }));
      showStatus('success', 'Staged icon image. Click Save Reference to store it in the library.');
    } catch (err) {
      showStatus('error', err instanceof Error ? err.message : 'Icon upload failed.');
    }
  };

  const handleUploadScreens = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    try {
      const uploadedScreens: ScreenItem[] = [];
      for (const file of Array.from(files)) {
        const dataUrl = await readValidatedImageDataUrl(file);
        const cleanTitle = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
        uploadedScreens.push({
          id: `scr-${crypto.randomUUID().slice(0, 8)}`,
          title: cleanTitle || 'Uploaded Screen',
          imageUrl: dataUrl,
          platform: draft.platform,
          screenTypes: [],
          uiElements: [],
          highlighted: false,
          viewport: 'desktop',
          createdAt: new Date().toISOString(),
        });
      }
      setDraft((prev) => {
        const nextScreens = [...prev.screens, ...uploadedScreens];
        return {
          ...prev,
          slug: prev.slug || slugifyText(prev.name || prev.url),
          featuredScreenId: prev.featuredScreenId || nextScreens[0]?.id,
          screens: nextScreens,
        };
      });
      showStatus(
        'success',
        `Staged ${uploadedScreens.length} screen(s). Click Save Reference to store them in the library.`,
      );
    } catch (err) {
      showStatus('error', err instanceof Error ? err.message : 'Screen upload failed.');
    }
  };

  const isEditingExisting = selectedRefId !== '__new__';

  const originalReference = useMemo(() => {
    if (!isEditingExisting || !library) return null;
    return library.references.find((r) => r.id === selectedRefId) ?? null;
  }, [isEditingExisting, library, selectedRefId]);

  const existingRefChanges = useMemo(() => {
    if (!originalReference) return [];
    return diffDesignReferences(originalReference, draft);
  }, [originalReference, draft]);

  const hasChanges = isEditingExisting
    ? originalReference
      ? existingRefChanges.length > 0
      : true
    : hasNewReferenceChanges(draft);

  const taxonomy = useMemo<TaxonomyConfig>(
    () =>
      library?.taxonomy ?? {
        categories: [],
        screenTypes: [],
        uiElements: [],
        flows: [],
      },
    [library],
  );

  const handleSaveReference = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasChanges) {
      return;
    }
    if (!draft.name.trim()) {
      showStatus('error', 'Name is required.');
      return;
    }
    const isNewReference = selectedRefId === '__new__';
    setSaving(true);
    setStatusBanner(null);
    try {
      const payload: DesignReference = {
        ...draft,
        slug: draft.slug || slugifyText(draft.name || draft.url),
      };
      const res = await saveAdminReference(payload);
      setLibrary(res.library);
      onLibraryChanged(res.library);
      if (isNewReference) {
        resetNewReferenceForm();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setDraft(structuredClone(res.reference));
        setSelectedRefId(res.reference.id);
      }
      showStatus('success', `Saved "${res.reference.name}" to public/data/library.json.`);
    } catch (err) {
      showStatus('error', err instanceof Error ? err.message : 'Failed to save reference.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteReference = async (ref: DesignReference) => {
    if (!window.confirm(`Delete "${ref.name}" and its local images?`)) return;
    try {
      const res = await deleteAdminReference(ref.id);
      setLibrary(res.library);
      onLibraryChanged(res.library);
      if (selectedRefId === ref.id) {
        selectNewReference();
      }
      showStatus('info', `Deleted "${ref.name}".`);
    } catch (err) {
      showStatus('error', err instanceof Error ? err.message : 'Failed to delete reference.');
    }
  };

  const filteredSidebarRefs = useMemo(() => {
    if (!library) return [];
    const q = sidebarSearch.trim().toLowerCase();
    if (!q) return library.references;
    return library.references.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.tagline.toLowerCase().includes(q) ||
        r.slug.toLowerCase().includes(q),
    );
  }, [library, sidebarSearch]);

  if (authLoading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-neutral-400" />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="mx-auto flex min-h-[80vh] max-w-md flex-col justify-center px-4">
        <div className="rounded-2xl border border-neutral-200 bg-white p-7 shadow-xl dark:border-neutral-800 dark:bg-[#171719]">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-neutral-950 dark:text-white">
                Local Admin Access
              </h1>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Available exclusively on localhost during development.
              </p>
            </div>
          </div>

          {!passwordConfigured && (
            <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
              <code>ADMIN_PASSWORD</code> is not configured in <code>.env</code>. Add it and
              refresh.
            </div>
          )}

          {authError && (
            <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-300">
              {authError}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-600 dark:text-neutral-300">
                Admin Password (from .env)
              </label>
              <div className="relative">
                <KeyRound className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  autoFocus
                  className="w-full rounded-xl border border-neutral-200 bg-neutral-50 py-2.5 pr-4 pl-10 text-sm text-neutral-950 outline-none focus:border-neutral-500 dark:border-neutral-700 dark:bg-[#111113] dark:text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={authSubmitting || !passwordInput}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-neutral-900 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              {authSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Unlock Admin Dashboard
            </button>
          </form>

          <button
            type="button"
            onClick={onBackToSite}
            className="mt-4 flex w-full items-center justify-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Return to public library
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      {/* Top Admin Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-4 dark:border-neutral-800">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToSite}
            className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Public Site
          </button>
          <div>
            <h1 className="text-xl font-bold text-neutral-950 dark:text-white">
              Admin Dashboard
            </h1>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {library?.references.length ?? 0} references · Stored in local JSON &amp;{' '}
              <code>public/library/</code>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTaxonomyPanel((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              showTaxonomyPanel
                ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                : 'border-neutral-200 text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800'
            }`}
          >
            <Tags className="h-3.5 w-3.5" />
            Manage Taxonomy
          </button>
          <button
            type="button"
            onClick={selectNewReference}
            className="inline-flex items-center gap-1.5 rounded-full bg-neutral-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            <Plus className="h-3.5 w-3.5" />
            New Reference
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            Lock
          </button>
        </div>
      </div>

      {statusBanner && (
        <div
          className={`mb-5 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            statusBanner.type === 'error'
              ? 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-300'
              : statusBanner.type === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300'
          }`}
        >
          <span>{statusBanner.text}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-xs font-semibold opacity-75 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Sidebar: Library Items */}
        <aside className="lg:col-span-4 xl:col-span-3">
          <div className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#171719]">
            <input
              type="text"
              value={sidebarSearch}
              onChange={(e) => setSidebarSearch(e.target.value)}
              placeholder="Filter entries..."
              className="mb-3 w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-900 outline-none focus:border-neutral-400 dark:border-neutral-800 dark:bg-[#111113] dark:text-white"
            />

            <div className="max-h-[70vh] space-y-1.5 overflow-y-auto">
              {filteredSidebarRefs.map((ref) => {
                const active = selectedRefId === ref.id && !showTaxonomyPanel;
                return (
                  <div
                    key={ref.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 transition-colors ${
                      active
                        ? 'border-neutral-900 bg-neutral-100 dark:border-white/40 dark:bg-neutral-800/80'
                        : 'border-transparent hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectExistingReference(ref)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      {ref.iconUrl ? (
                        <img
                          src={assetUrl(ref.iconUrl)}
                          alt={ref.name}
                          className="h-9 w-9 shrink-0 rounded-lg bg-white object-cover"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-neutral-800 text-xs font-bold text-white">
                          {ref.name.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-neutral-900 dark:text-white">
                          <span className="truncate">{ref.name}</span>
                          {selectedRefId === ref.id && hasChanges && (
                            <span
                              className="h-2 w-2 shrink-0 rounded-full bg-amber-500"
                              title="Unsaved changes"
                            />
                          )}
                        </p>
                        <p className="truncate text-[11px] text-neutral-500 dark:text-neutral-400">
                          {ref.platform} · {ref.screens.length}{' '}
                          {ref.screens.length === 1 ? 'screen' : 'screens'}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteReference(ref)}
                      className="rounded-lg p-1.5 text-neutral-400 hover:bg-red-500/10 hover:text-red-500"
                      title={`Delete ${ref.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}

              {filteredSidebarRefs.length === 0 && (
                <p className="py-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
                  No entries found.
                </p>
              )}
            </div>
          </div>
        </aside>

        {/* Right Main Panel */}
        <div className="space-y-6 lg:col-span-8 xl:col-span-9">
          {showTaxonomyPanel ? (
            <TaxonomyEditorPanel
              key={library ? 'loaded' : 'loading'}
              taxonomy={taxonomy}
              onSave={async (nextTax) => {
                try {
                  const updated = await saveAdminTaxonomy(nextTax);
                  setLibrary(updated);
                  onLibraryChanged(updated);
                  showStatus('success', 'Taxonomy tags updated.');
                  return updated.taxonomy;
                } catch (err) {
                  showStatus(
                    'error',
                    err instanceof Error ? err.message : 'Failed to save taxonomy.',
                  );
                  return null;
                }
              }}
            />
          ) : (
            <form
              key={`${selectedRefId}-${formResetKey}`}
              onSubmit={handleSaveReference}
              className="space-y-6"
            >
              {/* URL Auto-Capture & Logged-In Browser Studio */}
              <section className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171719]">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-2 text-base font-bold text-neutral-950 dark:text-white">
                      <Sparkles className="h-4 w-4 text-blue-500" />
                      URL Auto-Capture &amp; Logged-In Browser Studio
                    </h2>
                    <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                      Paste a link to automatically fetch metadata, icon, screenshots, and tag
                      suggestions — or launch a real browser window to log in with your own
                      account.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row">
                  <div className="relative flex-1">
                    <Globe className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                    <input
                      type="text"
                      value={captureUrlInput}
                      onChange={(e) => setCaptureUrlInput(e.target.value)}
                      placeholder="https://linear.app or app.notion.so"
                      className="w-full rounded-xl border border-neutral-200 bg-neutral-50 py-2.5 pr-4 pl-10 text-sm text-neutral-950 outline-none focus:border-neutral-500 dark:border-neutral-700 dark:bg-[#111113] dark:text-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleQuickCapture}
                    disabled={capturingQuick}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-neutral-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                  >
                    {capturingQuick ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Camera className="h-4 w-4" />
                    )}
                    Quick Auto-Capture
                  </button>
                  <button
                    type="button"
                    onClick={handleStartInteractive}
                    disabled={interactiveBusy}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-neutral-100 px-4 py-2.5 text-xs font-semibold text-neutral-900 transition-colors hover:bg-neutral-200 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white dark:hover:bg-neutral-700"
                  >
                    <Monitor className="h-4 w-4" />
                    Launch Interactive Browser
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
                  <AdminCheckbox
                    label="Also capture mobile (390×844) in Quick Capture"
                    checked={includeMobileCapture}
                    onChange={setIncludeMobileCapture}
                  />
                  <AdminCheckbox
                    label="Full-page desktop screenshot"
                    checked={fullPageCapture}
                    onChange={setFullPageCapture}
                  />
                  <AdminCheckbox
                    label="Remember logins locally (.blip-auth)"
                    checked={persistentProfile}
                    onChange={setPersistentProfile}
                  />
                  <button
                    type="button"
                    onClick={handleClearProfile}
                    className="text-xs font-medium text-neutral-500 underline hover:text-neutral-900 dark:hover:text-white"
                  >
                    Clear saved logins
                  </button>
                </div>

                {/* Live Interactive Session Panel */}
                {interactiveSession.active && (
                  <div className="mt-4 rounded-xl border border-blue-500/30 bg-blue-500/5 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 text-xs font-bold text-blue-600 dark:text-blue-400">
                          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                          Interactive Browser Active — Log in or navigate, then snap screens
                        </p>
                        <p className="mt-0.5 truncate text-xs text-neutral-600 dark:text-neutral-300">
                          {interactiveSession.currentTitle || 'Untitled page'} ·{' '}
                          <span className="text-neutral-400">
                            {interactiveSession.currentUrl}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleCloseInteractive}
                        className="rounded-lg border border-neutral-300 px-3 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-200 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                      >
                        Close Browser
                      </button>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={customSnapTitle}
                        onChange={(e) => setCustomSnapTitle(e.target.value)}
                        placeholder="Optional custom screen title..."
                        className="min-w-48 flex-1 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs text-neutral-900 outline-none dark:border-neutral-700 dark:bg-[#111113] dark:text-white"
                      />
                      <button
                        type="button"
                        disabled={interactiveBusy}
                        onClick={() => handleSnapInteractive('desktop')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950"
                      >
                        <Monitor className="h-3.5 w-3.5" />
                        Snap Desktop
                      </button>
                      <button
                        type="button"
                        disabled={interactiveBusy}
                        onClick={() => handleSnapInteractive('mobile')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                      >
                        <Smartphone className="h-3.5 w-3.5" />
                        Snap Mobile
                      </button>
                      <button
                        type="button"
                        disabled={interactiveBusy}
                        onClick={() => handleSnapInteractive('fullpage')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        Snap Full Page
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* Reference Metadata Form */}
              <section className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171719]">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                      {selectedRefId === '__new__' ? 'New Design Reference' : `Editing: ${draft.name}`}
                    </h2>
                    {isEditingExisting && (
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                          hasChanges
                            ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                            : 'border-neutral-200 bg-neutral-100 text-neutral-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-400'
                        }`}
                      >
                        {hasChanges
                          ? `${existingRefChanges.length} ${existingRefChanges.length === 1 ? 'change' : 'changes'}`
                          : 'No changes'}
                      </span>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={saving || !hasChanges}
                    title={!hasChanges ? 'Make a change before saving' : undefined}
                    className="inline-flex items-center gap-2 rounded-full bg-neutral-900 px-5 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-neutral-900 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 dark:disabled:hover:bg-white"
                  >
                    {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    Save Reference
                  </button>
                </div>

                {isEditingExisting && existingRefChanges.length > 0 && (
                  <div className="mb-4">
                    <ChangesPanel changes={existingRefChanges} />
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-neutral-500">
                      Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={draft.name}
                      onChange={(e) => {
                        const nextName = e.target.value;
                        setDraft((prev) => ({
                          ...prev,
                          name: nextName,
                          slug:
                            selectedRefId === '__new__'
                              ? slugifyText(nextName)
                              : prev.slug,
                        }));
                      }}
                      placeholder="e.g. Linear"
                      className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 outline-none focus:border-neutral-500 dark:border-neutral-700 dark:bg-[#111113] dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-neutral-500">
                      URL Slug
                    </label>
                    <input
                      type="text"
                      value={draft.slug}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, slug: slugifyText(e.target.value) }))
                      }
                      placeholder="linear"
                      className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 outline-none focus:border-neutral-500 dark:border-neutral-700 dark:bg-[#111113] dark:text-white"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-neutral-500">
                      Tagline / Short Description
                    </label>
                    <input
                      type="text"
                      value={draft.tagline}
                      onChange={(e) => setDraft((p) => ({ ...p, tagline: e.target.value }))}
                      placeholder="e.g. Plan and build products with speed"
                      className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 outline-none focus:border-neutral-500 dark:border-neutral-700 dark:bg-[#111113] dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-neutral-500">
                      Website URL
                    </label>
                    <input
                      type="text"
                      value={draft.url}
                      onChange={(e) => setDraft((p) => ({ ...p, url: e.target.value }))}
                      placeholder="https://linear.app"
                      className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 outline-none focus:border-neutral-500 dark:border-neutral-700 dark:bg-[#111113] dark:text-white"
                    />
                  </div>

                  <div className="flex items-end">
                    <AdminCheckbox
                      label="Featured"
                      checked={Boolean(draft.featured)}
                      onChange={(featured) => setDraft((p) => ({ ...p, featured }))}
                      className="font-medium sm:min-h-[38px]"
                    />
                  </div>

                  {/* Icon & Platform */}
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-neutral-500">
                      App Icon / Logo
                    </label>
                    <div className="flex items-center gap-3">
                      {draft.iconUrl ? (
                        <img
                          src={assetUrl(draft.iconUrl)}
                          alt="Icon preview"
                          className="h-12 w-12 rounded-xl border border-neutral-200 bg-white object-cover dark:border-neutral-700"
                        />
                      ) : (
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-dashed border-neutral-300 text-xs text-neutral-400 dark:border-neutral-700">
                          None
                        </div>
                      )}
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800">
                        <Upload className="h-3.5 w-3.5" />
                        Upload Icon
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            void handleUploadIcon(e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-neutral-500">
                      Platform
                    </label>
                    <div
                      role="radiogroup"
                      aria-label="Platform"
                      className="inline-flex items-center rounded-full border border-neutral-200 bg-neutral-100 p-1 dark:border-neutral-700 dark:bg-[#111113]"
                    >
                      {PLATFORMS.map((plat) => {
                        const active = draft.platform === plat;
                        return (
                          <button
                            key={plat}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() =>
                              setDraft((p) => ({
                                ...p,
                                platform: plat,
                                screens: p.screens.map((s) => ({ ...s, platform: plat })),
                              }))
                            }
                            className={`rounded-full px-3.5 py-1 text-xs font-medium transition-colors ${
                              active
                                ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                                : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
                            }`}
                          >
                            {plat}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Categories */}
                  <div className="sm:col-span-2">
                    <TagMultiPicker
                      label="Categories"
                      options={taxonomy.categories}
                      selected={draft.categories}
                      onChange={(categories) => setDraft((p) => ({ ...p, categories }))}
                    />
                  </div>
                </div>
              </section>

              {/* Screens Editor */}
              <section className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171719]">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="flex items-center gap-2 text-base font-bold text-neutral-950 dark:text-white">
                      <Layers className="h-4 w-4" />
                      Screens ({draft.screens.length})
                    </h2>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      Captured screens appear here, or upload PNG/JPG/WebP/SVG files manually (including Web &amp; iOS screenshots).
                    </p>
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-neutral-900 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200">
                    <Upload className="h-3.5 w-3.5" />
                    Upload Screens
                    <input
                      type="file"
                      multiple
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        void handleUploadScreens(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {draft.screens.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-neutral-300 py-10 text-center text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                    No screens yet. Use Quick Auto-Capture, Interactive Browser, or Upload Screens above.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {draft.screens.map((screen, index) => (
                      <ScreenEditorRow
                        key={screen.id}
                        screen={screen}
                        index={index}
                        total={draft.screens.length}
                        isCover={draft.featuredScreenId === screen.id}
                        taxonomy={taxonomy}
                        onSetCover={() =>
                          setDraft((p) => ({ ...p, featuredScreenId: screen.id }))
                        }
                        onChange={(updated) =>
                          setDraft((p) => ({
                            ...p,
                            screens: p.screens.map((s) => (s.id === screen.id ? updated : s)),
                          }))
                        }
                        onMove={(dir) => {
                          setDraft((p) => {
                            const next = [...p.screens];
                            const targetIdx = index + dir;
                            if (targetIdx < 0 || targetIdx >= next.length) return p;
                            const [item] = next.splice(index, 1);
                            next.splice(targetIdx, 0, item);
                            return { ...p, screens: next };
                          });
                        }}
                        onRemove={() => {
                          setDraft((p) => {
                            const nextScreens = p.screens.filter((s) => s.id !== screen.id);
                            return {
                              ...p,
                              featuredScreenId:
                                p.featuredScreenId === screen.id
                                  ? nextScreens[0]?.id
                                  : p.featuredScreenId,
                              screens: nextScreens,
                              flowGroups: p.flowGroups.map((fg) => ({
                                ...fg,
                                screenIds: fg.screenIds.filter((id) => id !== screen.id),
                              })),
                            };
                          });
                        }}
                      />
                    ))}
                  </div>
                )}
              </section>

              {/* Flow Groups Builder */}
              <FlowGroupsEditor
                flowGroups={draft.flowGroups}
                screens={draft.screens}
                flowOptions={taxonomy.flows}
                onChange={(flowGroups) => setDraft((p) => ({ ...p, flowGroups }))}
              />

              {/* Bottom Save Action */}
              <div className="space-y-3">
                {isEditingExisting && existingRefChanges.length > 0 && (
                  <ChangesPanel changes={existingRefChanges} compact />
                )}
                <div className="flex flex-wrap items-center justify-end gap-3">
                  {!hasChanges && (
                    <span className="text-xs text-neutral-500 dark:text-neutral-400">
                      {isEditingExisting ? 'No changes made yet.' : 'Enter or capture details to save.'}
                    </span>
                  )}
                  <button
                    type="submit"
                    disabled={saving || !hasChanges}
                    title={!hasChanges ? 'Make a change before saving' : undefined}
                    className="inline-flex items-center gap-2 rounded-full bg-neutral-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-neutral-900 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 dark:disabled:hover:bg-white"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Save Reference to Local Library
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

function ScreenEditorRow({
  screen,
  index,
  total,
  isCover,
  taxonomy,
  onSetCover,
  onChange,
  onMove,
  onRemove,
}: {
  screen: ScreenItem;
  index: number;
  total: number;
  isCover: boolean;
  taxonomy: TaxonomyConfig;
  onSetCover: () => void;
  onChange: (next: ScreenItem) => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}) {
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-neutral-200 bg-neutral-50/70 p-4 sm:flex-row dark:border-neutral-800 dark:bg-[#121214]">
      <div className="w-full shrink-0 sm:w-52">
        <div className="flex aspect-[16/10] items-center justify-center overflow-hidden rounded-lg border border-neutral-200 bg-neutral-100 p-1.5 dark:border-neutral-800 dark:bg-[#1b1b1e]">
          <img
            src={assetUrl(screen.imageUrl)}
            alt={screen.title}
            className="h-full w-full rounded object-contain"
          />
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-1">
          <button
            type="button"
            onClick={onSetCover}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${
              isCover
                ? 'bg-blue-600 text-white'
                : 'border border-neutral-300 text-neutral-600 hover:bg-neutral-200 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800'
            }`}
          >
            {isCover && <Check className="h-3 w-3" />}
            {isCover ? 'Card Cover' : 'Set Cover'}
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={index === 0}
              onClick={() => onMove(-1)}
              className="rounded p-1 text-neutral-500 hover:bg-neutral-200 disabled:opacity-30 dark:hover:bg-neutral-800"
              title="Move up"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={index === total - 1}
              onClick={() => onMove(1)}
              className="rounded p-1 text-neutral-500 hover:bg-neutral-200 disabled:opacity-30 dark:hover:bg-neutral-800"
              title="Move down"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onRemove}
              className="rounded p-1 text-neutral-400 hover:bg-red-500/10 hover:text-red-500"
              title="Remove screen"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-medium text-neutral-500">
              Screen Title
            </label>
            <input
              type="text"
              value={screen.title}
              onChange={(e) => onChange({ ...screen, title: e.target.value })}
              className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-900 outline-none dark:border-neutral-700 dark:bg-[#1a1a1d] dark:text-white"
            />
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={() => onChange({ ...screen, highlighted: !screen.highlighted })}
              className={`inline-flex w-full items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                screen.highlighted
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                  : 'border-neutral-200 text-neutral-600 dark:border-neutral-700 dark:text-neutral-400'
              }`}
            >
              <Star className={`h-3.5 w-3.5 ${screen.highlighted ? 'fill-current' : ''}`} />
              Highlight
            </button>
          </div>
        </div>

        <TagMultiPicker
          label="Screen Types"
          options={taxonomy.screenTypes}
          selected={screen.screenTypes}
          onChange={(screenTypes) => onChange({ ...screen, screenTypes })}
        />

        <TagMultiPicker
          label="UI Elements"
          options={taxonomy.uiElements}
          selected={screen.uiElements}
          onChange={(uiElements) => onChange({ ...screen, uiElements })}
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-neutral-500">
              Flow Category
            </label>
            <input
              list={`flow-options-${screen.id}`}
              value={screen.flow ?? ''}
              onChange={(e) => onChange({ ...screen, flow: e.target.value || undefined })}
              placeholder="e.g. Logging In, Setting Up"
              className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-900 outline-none dark:border-neutral-700 dark:bg-[#1a1a1d] dark:text-white"
            />
            <datalist id={`flow-options-${screen.id}`}>
              {taxonomy.flows.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-neutral-500">
              Notes (optional)
            </label>
            <input
              type="text"
              value={screen.notes ?? ''}
              onChange={(e) => onChange({ ...screen, notes: e.target.value || undefined })}
              placeholder="Design notes..."
              className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-900 outline-none dark:border-neutral-700 dark:bg-[#1a1a1d] dark:text-white"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function TagMultiPicker({
  label,
  options,
  selected,
  onChange,
}: {
  label: string;
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const [customTag, setCustomTag] = useState('');
  const allTags = Array.from(new Set([...options, ...selected]));

  const toggle = (tag: string) => {
    onChange(
      selected.includes(tag) ? selected.filter((t) => t !== tag) : [...selected, tag],
    );
  };

  const addCustom = () => {
    const clean = customTag.trim();
    if (!clean) return;
    if (!selected.includes(clean)) {
      onChange([...selected, clean]);
    }
    setCustomTag('');
  };

  return (
    <div>
      <label className="mb-1 block text-[11px] font-medium text-neutral-500">{label}</label>
      <div className="flex flex-wrap items-center gap-1.5">
        {allTags.map((tag) => {
          const active = selected.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              onClick={() => toggle(tag)}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                active
                  ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                  : 'border border-neutral-200 text-neutral-600 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800'
              }`}
            >
              {tag}
            </button>
          );
        })}
        <div className="inline-flex items-center gap-1">
          <input
            type="text"
            value={customTag}
            onChange={(e) => setCustomTag(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addCustom();
              }
            }}
            placeholder="+ Custom tag"
            className="w-28 rounded-full border border-neutral-200 bg-white px-2.5 py-0.5 text-[11px] text-neutral-900 outline-none dark:border-neutral-700 dark:bg-[#1a1a1d] dark:text-white"
          />
          {customTag.trim() && (
            <button
              type="button"
              onClick={addCustom}
              className="rounded-full bg-neutral-200 px-2 py-0.5 text-[11px] font-medium text-neutral-800 dark:bg-neutral-700 dark:text-white"
            >
              Add
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function FlowGroupsEditor({
  flowGroups,
  screens,
  flowOptions,
  onChange,
}: {
  flowGroups: FlowGroup[];
  screens: ScreenItem[];
  flowOptions: string[];
  onChange: (next: FlowGroup[]) => void;
}) {
  const addFlowGroup = () => {
    onChange([
      ...flowGroups,
      {
        id: `flow-${crypto.randomUUID().slice(0, 8)}`,
        name: 'New Flow Sequence',
        flowCategory: flowOptions[0] ?? 'Setting Up',
        description: '',
        screenIds: [],
      },
    ]);
  };

  return (
    <section className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171719]">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-neutral-950 dark:text-white">
            Flow Sequences (Optional)
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Group captured screens into ordered multi-step flows shown under the Flows tab.
          </p>
        </div>
        <button
          type="button"
          onClick={addFlowGroup}
          className="inline-flex items-center gap-1.5 rounded-full border border-neutral-300 px-3 py-1.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Flow Sequence
        </button>
      </div>

      {flowGroups.length === 0 ? (
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          No curated flow sequences yet.
        </p>
      ) : (
        <div className="space-y-4">
          {flowGroups.map((group) => (
            <div
              key={group.id}
              className="space-y-3 rounded-xl border border-neutral-200 bg-neutral-50/70 p-4 dark:border-neutral-800 dark:bg-[#121214]"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  value={group.name}
                  onChange={(e) =>
                    onChange(
                      flowGroups.map((g) =>
                        g.id === group.id ? { ...g, name: e.target.value } : g,
                      ),
                    )
                  }
                  placeholder="Flow title"
                  className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-900 outline-none dark:border-neutral-700 dark:bg-[#1a1a1d] dark:text-white"
                />
                <input
                  type="text"
                  value={group.flowCategory ?? ''}
                  onChange={(e) =>
                    onChange(
                      flowGroups.map((g) =>
                        g.id === group.id
                          ? { ...g, flowCategory: e.target.value || undefined }
                          : g,
                      ),
                    )
                  }
                  placeholder="Flow category (e.g. Setting Up)"
                  className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-900 outline-none dark:border-neutral-700 dark:bg-[#1a1a1d] dark:text-white"
                />
                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => onChange(flowGroups.filter((g) => g.id !== group.id))}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs text-red-500 hover:bg-red-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Flow
                  </button>
                </div>
              </div>

              <input
                type="text"
                value={group.description ?? ''}
                onChange={(e) =>
                  onChange(
                    flowGroups.map((g) =>
                      g.id === group.id ? { ...g, description: e.target.value } : g,
                    ),
                  )
                }
                placeholder="Optional short description..."
                className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-900 outline-none dark:border-neutral-700 dark:bg-[#1a1a1d] dark:text-white"
              />

              <div>
                <p className="mb-1.5 text-[11px] font-medium text-neutral-500">
                  Select screens in step order:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {screens.map((sc) => {
                    const stepPos = group.screenIds.indexOf(sc.id);
                    const included = stepPos !== -1;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => {
                          const nextIds = included
                            ? group.screenIds.filter((id) => id !== sc.id)
                            : [...group.screenIds, sc.id];
                          onChange(
                            flowGroups.map((g) =>
                              g.id === group.id ? { ...g, screenIds: nextIds } : g,
                            ),
                          );
                        }}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          included
                            ? 'bg-blue-600 text-white'
                            : 'border border-neutral-200 text-neutral-600 dark:border-neutral-700 dark:text-neutral-300'
                        }`}
                      >
                        {included ? `${stepPos + 1}. ` : '+ '}
                        {sc.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function TaxonomyEditorPanel({
  taxonomy,
  onSave,
}: {
  taxonomy: TaxonomyConfig;
  onSave: (next: TaxonomyConfig) => Promise<TaxonomyConfig | null>;
}) {
  const [draftTax, setDraftTax] = useState<TaxonomyConfig>(() => structuredClone(taxonomy));
  const [newTags, setNewTags] = useState<Record<keyof TaxonomyConfig, string>>({
    categories: '',
    screenTypes: '',
    uiElements: '',
    flows: '',
  });
  const [saving, setSaving] = useState(false);

  const changes = useMemo(
    () => diffTaxonomyConfigs(taxonomy, draftTax),
    [taxonomy, draftTax],
  );
  const hasChanges = changes.length > 0;

  const buckets: Array<{ key: keyof TaxonomyConfig; title: string; placeholder: string }> = [
    { key: 'categories', title: 'Categories', placeholder: 'Add category...' },
    { key: 'screenTypes', title: 'Screen Types', placeholder: 'Add screen type...' },
    { key: 'uiElements', title: 'UI Elements', placeholder: 'Add UI element...' },
    { key: 'flows', title: 'Flows', placeholder: 'Add flow...' },
  ];

  const addTag = (key: keyof TaxonomyConfig) => {
    const clean = newTags[key].trim();
    if (!clean) return;
    if (!draftTax[key].includes(clean)) {
      setDraftTax((prev) => ({ ...prev, [key]: [...prev[key], clean] }));
    }
    setNewTags((prev) => ({ ...prev, [key]: '' }));
  };

  return (
    <div className="space-y-6 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#171719]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-base font-bold text-neutral-950 dark:text-white">
              Global Taxonomy Tags
            </h2>
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                hasChanges
                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                  : 'border-neutral-200 bg-neutral-100 text-neutral-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-400'
              }`}
            >
              {hasChanges
                ? `${changes.length} ${changes.length === 1 ? 'change' : 'changes'}`
                : 'No changes'}
            </span>
          </div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Configure the Categories, Screen Types, UI Elements, and Flows shown on the explore
            page.
          </p>
        </div>
        <button
          type="button"
          disabled={saving || !hasChanges}
          title={!hasChanges ? 'Make a change before saving' : undefined}
          onClick={async () => {
            if (!hasChanges) return;
            setSaving(true);
            try {
              const saved = await onSave(draftTax);
              if (saved) {
                setDraftTax(structuredClone(saved));
              }
            } finally {
              setSaving(false);
            }
          }}
          className="inline-flex items-center gap-2 rounded-full bg-neutral-900 px-5 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-neutral-900 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 dark:disabled:hover:bg-white"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          Save Taxonomy
        </button>
      </div>

      {hasChanges && <ChangesPanel changes={changes} />}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {buckets.map(({ key, title, placeholder }) => {
          const bucketDiff = diffTaxonomyBucket(taxonomy[key], draftTax[key]);
          const addedSet = new Set(bucketDiff.added);

          return (
            <div
              key={key}
              className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-neutral-900 dark:text-white">
                  {title}
                </h3>
                {(bucketDiff.added.length > 0 ||
                  bucketDiff.removed.length > 0 ||
                  bucketDiff.reordered) && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {bucketDiff.added.length > 0 && (
                      <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                        +{bucketDiff.added.length}
                      </span>
                    )}
                    {bucketDiff.removed.length > 0 && (
                      <span className="inline-flex items-center rounded-full border border-red-500/30 bg-red-500/15 px-2 py-0.5 text-[10px] font-semibold text-red-700 dark:text-red-300">
                        -{bucketDiff.removed.length}
                      </span>
                    )}
                    {bucketDiff.reordered && (
                      <span className="inline-flex items-center rounded-full border border-blue-500/30 bg-blue-500/15 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                        Reordered
                      </span>
                    )}
                  </div>
                )}
              </div>
              <div className="mb-3 flex flex-wrap gap-1.5">
                {draftTax[key].map((tag) => {
                  const isAdded = addedSet.has(tag);
                  return (
                    <span
                      key={tag}
                      title={isAdded ? 'Unsaved addition' : undefined}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                        isAdded
                          ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200'
                      }`}
                    >
                      {tag}
                      <button
                        type="button"
                        onClick={() =>
                          setDraftTax((prev) => ({
                            ...prev,
                            [key]: prev[key].filter((t) => t !== tag),
                          }))
                        }
                        className={`ml-0.5 ${
                          isAdded
                            ? 'text-emerald-600/70 hover:text-red-500 dark:text-emerald-300/70'
                            : 'text-neutral-400 hover:text-red-500'
                        }`}
                        aria-label={`Remove ${tag}`}
                      >
                        ×
                      </button>
                    </span>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newTags[key]}
                  onChange={(e) => setNewTags((p) => ({ ...p, [key]: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTag(key);
                    }
                  }}
                  placeholder={placeholder}
                  className="flex-1 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-xs text-neutral-900 outline-none dark:border-neutral-700 dark:bg-[#111113] dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => addTag(key)}
                  className="rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-white dark:text-neutral-950"
                >
                  Add
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Stylized checkbox matching the Admin Dashboard monochrome control palette
 * while preserving a native visually hidden checkbox for keyboard and screen-reader accessibility.
 */
function AdminCheckbox({
  label,
  checked,
  onChange,
  className = '',
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
}) {
  return (
    <label
      className={`group inline-flex cursor-pointer items-center gap-2 select-none text-xs transition-colors ${
        checked
          ? 'text-neutral-900 dark:text-neutral-100'
          : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
      } ${className}`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition-all duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-neutral-900/25 peer-focus-visible:ring-offset-1 peer-focus-visible:ring-offset-white dark:peer-focus-visible:ring-white/30 dark:peer-focus-visible:ring-offset-[#171719] ${
          checked
            ? 'border-neutral-900 bg-neutral-900 text-white shadow-xs dark:border-white dark:bg-white dark:text-neutral-950'
            : 'border-neutral-300 bg-neutral-50 group-hover:border-neutral-400 dark:border-neutral-700 dark:bg-[#111113] dark:group-hover:border-neutral-500'
        }`}
      >
        <Check
          className={`h-3 w-3 stroke-[2.5] transition-transform duration-150 ${
            checked ? 'scale-100 opacity-100' : 'scale-75 opacity-0'
          }`}
        />
      </span>
      <span>{label}</span>
    </label>
  );
}
