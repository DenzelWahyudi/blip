export type ScopeKind = 'App' | 'Site';

export type PlatformKind = 'Web' | 'Site' | 'iOS' | 'Android';

export type ViewportKind = 'desktop' | 'mobile' | 'fullpage';

export interface ScreenItem {
  id: string;
  title: string;
  imageUrl: string;
  platform: PlatformKind;
  screenTypes: string[];
  uiElements: string[];
  flow?: string;
  highlighted?: boolean;
  viewport?: ViewportKind;
  sourceUrl?: string;
  notes?: string;
  createdAt: string;
}

export interface FlowGroup {
  id: string;
  name: string;
  flowCategory?: string;
  description?: string;
  screenIds: string[];
}

export interface DesignReference {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  url: string;
  kind: ScopeKind;
  platforms: PlatformKind[];
  categories: string[];
  iconUrl: string;
  featuredScreenId?: string;
  featured?: boolean;
  screens: ScreenItem[];
  flowGroups: FlowGroup[];
  createdAt: string;
  updatedAt: string;
}

export interface TaxonomyConfig {
  categories: string[];
  screenTypes: string[];
  uiElements: string[];
  flows: string[];
}

export interface LibraryData {
  version: 1;
  updatedAt: string;
  taxonomy: TaxonomyConfig;
  references: DesignReference[];
}

export interface CaptureMetadataSuggestion {
  name: string;
  tagline: string;
  canonicalUrl: string;
  kind: ScopeKind;
  suggestedCategories: string[];
  iconUrl?: string;
}

export interface CapturedScreenDraft {
  tempId: string;
  title: string;
  imageUrl: string;
  platform: PlatformKind;
  viewport: ViewportKind;
  sourceUrl: string;
  suggestedScreenTypes: string[];
  suggestedUiElements: string[];
  suggestedFlow?: string;
}

export interface QuickCaptureResponse {
  metadata: CaptureMetadataSuggestion;
  screens: CapturedScreenDraft[];
}

export interface InteractiveSessionState {
  active: boolean;
  sessionId?: string;
  currentUrl?: string;
  currentTitle?: string;
  persistentProfile?: boolean;
  slug?: string;
}
