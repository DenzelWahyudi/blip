import type {
  CapturedScreenDraft,
  CaptureMetadataSuggestion,
  DesignReference,
  InteractiveSessionState,
  LibraryData,
  PlatformKind,
  QuickCaptureResponse,
  TaxonomyConfig,
  ViewportKind,
} from '../types/library';

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const payload = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(payload.error || `Request failed (${res.status})`);
  }
  return payload;
}

export function checkAdminAuthStatus() {
  return apiJson<{ authenticated: boolean; passwordConfigured: boolean }>(
    '/api/admin/auth/status',
  );
}

export function loginAdmin(password: string) {
  return apiJson<{ ok: boolean }>('/api/admin/auth/login', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export function logoutAdmin() {
  return apiJson<{ ok: boolean }>('/api/admin/auth/logout', { method: 'POST' });
}

export function fetchAdminLibrary() {
  return apiJson<LibraryData>('/api/admin/library');
}

export function saveAdminTaxonomy(taxonomy: TaxonomyConfig) {
  return apiJson<LibraryData>('/api/admin/taxonomy', {
    method: 'PUT',
    body: JSON.stringify(taxonomy),
  });
}

export function saveAdminReference(reference: DesignReference) {
  return apiJson<{ reference: DesignReference; library: LibraryData }>(
    '/api/admin/references',
    {
      method: 'POST',
      body: JSON.stringify(reference),
    },
  );
}

export function deleteAdminReference(id: string) {
  return apiJson<{ ok: boolean; library: LibraryData }>(
    `/api/admin/references/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  );
}

export function uploadAdminAsset(payload: {
  slug: string;
  kind: 'icon' | 'screen';
  filename: string;
  base64Data: string;
}) {
  return apiJson<{ imageUrl: string }>('/api/admin/upload', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteAdminAsset(imageUrl: string) {
  return apiJson<{ ok: boolean }>('/api/admin/delete-asset', {
    method: 'POST',
    body: JSON.stringify({ imageUrl }),
  });
}

export function quickCaptureUrl(payload: {
  url: string;
  slug?: string;
  includeMobile?: boolean;
  fullPage?: boolean;
}) {
  return apiJson<QuickCaptureResponse>('/api/admin/capture/quick', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function getInteractiveSession() {
  return apiJson<InteractiveSessionState>('/api/admin/capture/session');
}

export function startInteractiveSession(payload: {
  url: string;
  slug?: string;
  persistentProfile?: boolean;
}) {
  return apiJson<InteractiveSessionState>('/api/admin/capture/session/start', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function snapInteractiveSession(payload: {
  slug?: string;
  viewport?: ViewportKind;
  platform?: PlatformKind;
  title?: string;
}) {
  return apiJson<{
    metadata: CaptureMetadataSuggestion;
    screen: CapturedScreenDraft;
  }>('/api/admin/capture/session/snap', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function closeInteractiveSession() {
  return apiJson<{ active: boolean }>('/api/admin/capture/session/close', {
    method: 'POST',
  });
}

export function clearInteractiveProfile() {
  return apiJson<{ ok: boolean }>('/api/admin/capture/session/clear-profile', {
    method: 'POST',
  });
}
