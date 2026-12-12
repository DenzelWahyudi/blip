import type {
  DesignReference,
  LibraryData,
  PlatformKind,
  ScreenItem,
  TaxonomyConfig,
} from '../types/library';

export type TaxonomyBucket = 'categories' | 'screenTypes' | 'uiElements' | 'flows';

export interface TaxonomyBucketMeta {
  bucket: TaxonomyBucket;
  label: string;
  modalTitle: string;
  optionsKey: keyof TaxonomyConfig;
}

export const TAXONOMY_BUCKETS: TaxonomyBucketMeta[] = [
  {
    bucket: 'categories',
    label: 'Categories',
    modalTitle: 'Categories',
    optionsKey: 'categories',
  },
  {
    bucket: 'screenTypes',
    label: 'Screens',
    modalTitle: 'Screen Types',
    optionsKey: 'screenTypes',
  },
  {
    bucket: 'uiElements',
    label: 'UI Elements',
    modalTitle: 'UI Elements',
    optionsKey: 'uiElements',
  },
  {
    bucket: 'flows',
    label: 'Flows',
    modalTitle: 'Flows',
    optionsKey: 'flows',
  },
];

export interface ActiveFilters {
  platform: 'All' | PlatformKind;
  categories: string[];
  screenTypes: string[];
  uiElements: string[];
  flows: string[];
  query: string;
  sortBy: 'latest' | 'featured' | 'name';
}

export interface SavedState {
  referenceIds: string[];
  screenKeys: string[]; // format: `${refId}::${screenId}`
}

const SAVED_STORAGE_KEY = 'blip_saved_v1';
const THEME_STORAGE_KEY = 'blip_theme';

export function assetUrl(urlPath: string): string {
  if (!urlPath) return '';
  if (/^(https?:|data:|blob:)/i.test(urlPath)) return urlPath;
  const base = import.meta.env.BASE_URL || '/';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = urlPath.replace(/^\/+/, '');
  return `${cleanBase}${cleanPath}`;
}

export function normalizePlatform(value: unknown): PlatformKind {
  return value === 'iOS' ? 'iOS' : 'Web';
}

type RawDesignReference = Omit<DesignReference, 'platform'> & {
  platform?: unknown;
  platforms?: unknown;
};

function normalizeReference(raw: RawDesignReference): DesignReference {
  const legacyFirst = Array.isArray(raw.platforms) ? raw.platforms[0] : undefined;
  const platform = normalizePlatform(raw.platform ?? legacyFirst);
  const { platforms: _legacyPlatforms, ...rest } = raw;
  void _legacyPlatforms;
  return {
    ...rest,
    platform,
    screens: Array.isArray(raw.screens)
      ? raw.screens.map((s) => ({ ...s, platform }))
      : [],
  };
}

export async function fetchLibraryData(bustCache = false): Promise<LibraryData> {
  const url = assetUrl('/data/library.json') + (bustCache ? `?t=${Date.now()}` : '');
  const res = await fetch(url, { cache: bustCache ? 'no-store' : 'default' });
  if (!res.ok) {
    throw new Error(`Failed to load library data (${res.status})`);
  }
  const data = (await res.json()) as Omit<LibraryData, 'references'> & {
    references: RawDesignReference[];
  };
  return {
    ...data,
    references: Array.isArray(data.references)
      ? data.references.map(normalizeReference)
      : [],
  };
}

export function getStoredTheme(): 'dark' | 'light' {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function applyTheme(theme: 'dark' | 'light'): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage errors
  }
  document.documentElement.classList.toggle('dark', theme === 'dark');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? '#111111' : '#fafafa');
  }
}

export function loadSavedState(): SavedState {
  try {
    const raw = localStorage.getItem(SAVED_STORAGE_KEY);
    if (!raw) return { referenceIds: [], screenKeys: [] };
    const parsed = JSON.parse(raw) as Partial<SavedState>;
    return {
      referenceIds: Array.isArray(parsed.referenceIds) ? parsed.referenceIds : [],
      screenKeys: Array.isArray(parsed.screenKeys) ? parsed.screenKeys : [],
    };
  } catch {
    return { referenceIds: [], screenKeys: [] };
  }
}

export function persistSavedState(state: SavedState): void {
  try {
    localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export function makeScreenKey(referenceId: string, screenId: string): string {
  return `${referenceId}::${screenId}`;
}

export function getFeaturedScreen(ref: DesignReference): ScreenItem | undefined {
  if (ref.featuredScreenId) {
    const exact = ref.screens.find((s) => s.id === ref.featuredScreenId);
    if (exact) return exact;
  }
  return ref.screens.find((s) => s.highlighted) ?? ref.screens[0];
}

export function screenMatchesFilters(
  ref: DesignReference,
  screen: ScreenItem,
  filters: ActiveFilters,
): boolean {
  if (filters.platform !== 'All' && screen.platform !== filters.platform) {
    return false;
  }
  if (
    filters.screenTypes.length > 0 &&
    !filters.screenTypes.some((t) => screen.screenTypes.includes(t))
  ) {
    return false;
  }
  if (
    filters.uiElements.length > 0 &&
    !filters.uiElements.some((el) => screen.uiElements.includes(el))
  ) {
    return false;
  }
  if (filters.flows.length > 0) {
    const matchesScreenFlow = Boolean(screen.flow && filters.flows.includes(screen.flow));
    const matchesFlowGroup = ref.flowGroups.some(
      (fg) =>
        fg.flowCategory &&
        filters.flows.includes(fg.flowCategory) &&
        fg.screenIds.includes(screen.id),
    );
    if (!matchesScreenFlow && !matchesFlowGroup) {
      return false;
    }
  }
  return true;
}

export function filterReferences(
  references: DesignReference[],
  filters: ActiveFilters,
): DesignReference[] {
  const q = filters.query.trim().toLowerCase();

  const filtered = references.filter((ref) => {
    if (filters.platform !== 'All' && ref.platform !== filters.platform) {
      return false;
    }
    if (
      filters.categories.length > 0 &&
      !filters.categories.some((cat) => ref.categories.includes(cat))
    ) {
      return false;
    }

    const hasScreenFilter =
      filters.screenTypes.length > 0 ||
      filters.uiElements.length > 0 ||
      filters.flows.length > 0;

    if (hasScreenFilter) {
      const anyMatchingScreen = ref.screens.some((screen) =>
        screenMatchesFilters(ref, screen, filters),
      );
      if (!anyMatchingScreen) return false;
    }

    if (q) {
      const haystack = [
        ref.name,
        ref.tagline,
        ref.url,
        ...ref.categories,
        ref.platform,
        ...ref.screens.flatMap((s) => [
          s.title,
          ...s.screenTypes,
          ...s.uiElements,
          s.flow ?? '',
        ]),
        ...ref.flowGroups.map((fg) => `${fg.name} ${fg.flowCategory ?? ''}`),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    if (filters.sortBy === 'name') {
      return a.name.localeCompare(b.name);
    }
    if (filters.sortBy === 'featured') {
      const featDiff = Number(Boolean(b.featured)) - Number(Boolean(a.featured));
      if (featDiff !== 0) return featDiff;
    }
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}

export function countActiveTaxonomyFilters(filters: ActiveFilters): number {
  return (
    filters.categories.length +
    filters.screenTypes.length +
    filters.uiElements.length +
    filters.flows.length +
    (filters.platform !== 'All' ? 1 : 0)
  );
}

export const DEFAULT_FILTERS: ActiveFilters = {
  platform: 'All',
  categories: [],
  screenTypes: [],
  uiElements: [],
  flows: [],
  query: '',
  sortBy: 'latest',
};
