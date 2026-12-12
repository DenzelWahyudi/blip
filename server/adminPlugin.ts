import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Buffer } from 'node:buffer';
import { loadEnv } from 'vite';
import type { Plugin } from 'vite';
import type {
  DesignReference,
  LibraryData,
  PlatformKind,
  TaxonomyConfig,
} from '../src/types/library.ts';
import { CaptureManager, parseImageDataUrl, sanitizeSlug } from './captureManager.ts';

const COOKIE_NAME = 'blip_admin_session';
const MAX_BODY_BYTES = 25 * 1024 * 1024;
const MAX_REFERENCE_BODY_BYTES = 150 * 1024 * 1024;

function isLoopbackRequest(req: IncomingMessage): boolean {
  const remote = req.socket.remoteAddress ?? '';
  const allowedRemote =
    remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
  if (!allowedRemote) return false;

  const host = (req.headers.host ?? '').toLowerCase();
  return (
    host.startsWith('localhost') ||
    host.startsWith('127.0.0.1') ||
    host.startsWith('[::1]')
  );
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    result[key] = decodeURIComponent(val);
  }
  return result;
}

function timingSafePasswordMatch(expected: string, actual: string): boolean {
  const h1 = crypto.createHash('sha256').update(expected).digest();
  const h2 = crypto.createHash('sha256').update(actual).digest();
  return crypto.timingSafeEqual(h1, h2);
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

async function readJsonBody<T>(
  req: IncomingMessage,
  maxBytes = MAX_BODY_BYTES,
): Promise<T> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      const limitMb = Math.round(maxBytes / (1024 * 1024));
      throw new Error(`Request payload exceeds ${limitMb} MB limit.`);
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {} as T;
  return JSON.parse(raw) as T;
}

function mergeTaxonomyFromReference(taxonomy: TaxonomyConfig, ref: DesignReference): TaxonomyConfig {
  const addUnique = (existing: string[], incoming: string[]) => {
    const set = new Set(existing);
    for (const item of incoming) {
      const clean = item.trim();
      if (clean) set.add(clean);
    }
    return Array.from(set);
  };

  return {
    categories: addUnique(taxonomy.categories, ref.categories),
    screenTypes: addUnique(
      taxonomy.screenTypes,
      ref.screens.flatMap((s) => s.screenTypes),
    ),
    uiElements: addUnique(
      taxonomy.uiElements,
      ref.screens.flatMap((s) => s.uiElements),
    ),
    flows: addUnique(
      taxonomy.flows,
      [
        ...ref.screens.map((s) => s.flow ?? ''),
        ...ref.flowGroups.map((fg) => fg.flowCategory ?? ''),
      ],
    ),
  };
}

export function localAdminPlugin(): Plugin {
  let rootDir = '';
  let libraryPath = '';
  let captureManager: CaptureManager;
  const activeSessions = new Set<string>();

  const readLibrary = (): LibraryData => {
    if (!fs.existsSync(libraryPath)) {
      const empty: LibraryData = {
        version: 1,
        updatedAt: new Date().toISOString(),
        taxonomy: {
          categories: ['Business', 'Finance', 'Education', 'Shopping', 'Health & Fitness'],
          screenTypes: ['Dashboard', 'Filter & Sort', 'Home', 'Login', 'Charts'],
          uiElements: ['Progress Indicator', 'Card', 'Navigation Menu', 'Dialog', 'Side Navigation'],
          flows: ['Searching & Finding', 'Setting Up', 'Reporting', 'Chatting & Sending', 'Messages', 'Logging In'],
        },
        references: [],
      };
      fs.mkdirSync(path.dirname(libraryPath), { recursive: true });
      fs.writeFileSync(libraryPath, JSON.stringify(empty, null, 2));
      return empty;
    }
    return JSON.parse(fs.readFileSync(libraryPath, 'utf8')) as LibraryData;
  };

  const writeLibrary = (data: LibraryData): void => {
    const next: LibraryData = {
      ...data,
      updatedAt: new Date().toISOString(),
    };
    fs.mkdirSync(path.dirname(libraryPath), { recursive: true });
    const tmpPath = `${libraryPath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2));
    fs.renameSync(tmpPath, libraryPath);
  };

  const getConfiguredPassword = (): string => {
    const env = loadEnv('', rootDir, '');
    return env.ADMIN_PASSWORD ?? '';
  };

  const isAuthenticated = (req: IncomingMessage): boolean => {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[COOKIE_NAME];
    return Boolean(token && activeSessions.has(token));
  };

  const baseLibraryDir = (): string => path.resolve(rootDir, 'public', 'library');

  const resolveLibraryAsset = (
    publicAssetUrl: string,
  ): { absPath: string; slug: string; isScreen: boolean; filename: string } | null => {
    if (!publicAssetUrl.startsWith('/library/')) return null;
    const rel = publicAssetUrl.replace(/^\/+/, '');
    const parts = rel.split('/');
    // Expected: library/<slug>/<filename> or library/<slug>/screens/<filename>
    if (parts.length < 3 || parts[0] !== 'library') return null;
    const base = baseLibraryDir();
    const absPath = path.resolve(rootDir, 'public', rel);
    if (!absPath.startsWith(base + path.sep)) return null;
    const slug = parts[1] ?? '';
    const isScreen = parts[2] === 'screens' && parts.length >= 4;
    const filename = parts[parts.length - 1] ?? '';
    if (!slug || !filename) return null;
    return { absPath, slug, isScreen, filename };
  };

  const pruneEmptySlugDirs = (slug: string): void => {
    const safeSlug = sanitizeSlug(slug);
    const base = baseLibraryDir();
    const slugDir = path.resolve(base, safeSlug);
    if (!slugDir.startsWith(base + path.sep) || !fs.existsSync(slugDir)) return;

    const screensDir = path.join(slugDir, 'screens');
    if (fs.existsSync(screensDir) && fs.readdirSync(screensDir).length === 0) {
      fs.rmdirSync(screensDir);
    }
    if (fs.existsSync(slugDir) && fs.readdirSync(slugDir).length === 0) {
      fs.rmdirSync(slugDir);
    }
  };

  const removeSingleAssetSafe = (publicAssetUrl: string): void => {
    const resolved = resolveLibraryAsset(publicAssetUrl);
    if (!resolved) return;
    if (fs.existsSync(resolved.absPath)) {
      fs.rmSync(resolved.absPath, { force: true });
    }
    pruneEmptySlugDirs(resolved.slug);
  };

  const collectReferencedUrls = (refs: DesignReference[]): Set<string> => {
    const urls = new Set<string>();
    for (const r of refs) {
      if (r.iconUrl) urls.add(r.iconUrl);
      for (const s of r.screens) {
        if (s.imageUrl) urls.add(s.imageUrl);
      }
    }
    return urls;
  };

  const pruneUnreferencedInSlugDir = (
    slugToPrune: string,
    keepAbsPaths: Set<string>,
  ): void => {
    const slugDir = path.resolve(baseLibraryDir(), sanitizeSlug(slugToPrune));
    if (!slugDir.startsWith(baseLibraryDir() + path.sep) || !fs.existsSync(slugDir)) return;

    for (const entry of fs.readdirSync(slugDir, { withFileTypes: true })) {
      if (entry.isFile()) {
        const filePath = path.join(slugDir, entry.name);
        if (!keepAbsPaths.has(filePath)) fs.rmSync(filePath, { force: true });
      } else if (entry.isDirectory() && entry.name === 'screens') {
        const screensDir = path.join(slugDir, 'screens');
        for (const sub of fs.readdirSync(screensDir, { withFileTypes: true })) {
          if (sub.isFile()) {
            const subPath = path.join(screensDir, sub.name);
            if (!keepAbsPaths.has(subPath)) fs.rmSync(subPath, { force: true });
          }
        }
      }
    }
    pruneEmptySlugDirs(slugToPrune);
  };

  const materializePendingAssets = (
    ref: DesignReference,
  ): { reference: DesignReference; writtenAbsPaths: string[] } => {
    interface PendingWrite {
      absPath: string;
      publicUrl: string;
      buffer: Buffer;
      apply: (url: string) => void;
    }

    const pendingWrites: PendingWrite[] = [];
    const safeSlug = sanitizeSlug(ref.slug);
    let nextIconUrl = ref.iconUrl;
    const nextScreens = ref.screens.map((s) => ({ ...s }));

    // Parse and validate every pending data URL before touching the filesystem.
    if (nextIconUrl.startsWith('data:')) {
      const { buffer, ext } = parseImageDataUrl(nextIconUrl);
      const filename = `icon-${Date.now()}.${ext}`;
      pendingWrites.push({
        absPath: path.join(baseLibraryDir(), safeSlug, filename),
        publicUrl: `/library/${safeSlug}/${filename}`,
        buffer,
        apply: (url) => {
          nextIconUrl = url;
        },
      });
    }

    for (let i = 0; i < nextScreens.length; i += 1) {
      const screen = nextScreens[i];
      if (!screen.imageUrl.startsWith('data:')) continue;
      const { buffer, ext } = parseImageDataUrl(screen.imageUrl);
      const label = screen.viewport ? `-${screen.viewport}` : '';
      const filename = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}${label}.${ext}`;
      pendingWrites.push({
        absPath: path.join(baseLibraryDir(), safeSlug, 'screens', filename),
        publicUrl: `/library/${safeSlug}/screens/${filename}`,
        buffer,
        apply: (url) => {
          nextScreens[i] = { ...nextScreens[i], imageUrl: url };
        },
      });
    }

    const writtenAbsPaths: string[] = [];
    try {
      for (const item of pendingWrites) {
        fs.mkdirSync(path.dirname(item.absPath), { recursive: true });
        fs.writeFileSync(item.absPath, item.buffer);
        writtenAbsPaths.push(item.absPath);
        item.apply(item.publicUrl);
      }
    } catch (err) {
      for (const writtenPath of writtenAbsPaths) {
        fs.rmSync(writtenPath, { force: true });
      }
      pruneEmptySlugDirs(safeSlug);
      throw err;
    }

    return {
      reference: {
        ...ref,
        iconUrl: nextIconUrl,
        screens: nextScreens,
      },
      writtenAbsPaths,
    };
  };

  const relocateAndPruneReferenceAssets = (
    ref: DesignReference,
    otherRefs: DesignReference[],
    previousSlug?: string,
  ): DesignReference => {
    const otherUrls = collectReferencedUrls(otherRefs);
    const touchedOldSlugs = new Set<string>();
    if (previousSlug && previousSlug !== ref.slug) {
      touchedOldSlugs.add(previousSlug);
    }

    const relocateOne = (assetUrl: string, kind: 'icon' | 'screen'): string => {
      const resolved = resolveLibraryAsset(assetUrl);
      if (!resolved || !fs.existsSync(resolved.absPath)) return assetUrl;
      if (resolved.slug === ref.slug) return assetUrl;

      const targetDir =
        kind === 'screen'
          ? path.join(baseLibraryDir(), ref.slug, 'screens')
          : path.join(baseLibraryDir(), ref.slug);
      fs.mkdirSync(targetDir, { recursive: true });

      let targetFilename = resolved.filename;
      let destPath = path.join(targetDir, targetFilename);
      if (fs.existsSync(destPath) && path.resolve(destPath) !== resolved.absPath) {
        targetFilename = `${Date.now()}-${resolved.filename}`;
        destPath = path.join(targetDir, targetFilename);
      }

      if (otherUrls.has(assetUrl)) {
        fs.copyFileSync(resolved.absPath, destPath);
      } else {
        fs.renameSync(resolved.absPath, destPath);
        touchedOldSlugs.add(resolved.slug);
      }

      return kind === 'screen'
        ? `/library/${ref.slug}/screens/${targetFilename}`
        : `/library/${ref.slug}/${targetFilename}`;
    };

    const nextIconUrl = ref.iconUrl ? relocateOne(ref.iconUrl, 'icon') : '';
    const nextScreens = ref.screens.map((s) => ({
      ...s,
      imageUrl: s.imageUrl ? relocateOne(s.imageUrl, 'screen') : s.imageUrl,
    }));

    const updatedRef: DesignReference = {
      ...ref,
      iconUrl: nextIconUrl,
      screens: nextScreens,
    };

    const keepAbsPaths = new Set<string>();
    for (const url of [...collectReferencedUrls([updatedRef]), ...otherUrls]) {
      const resolved = resolveLibraryAsset(url);
      if (resolved) keepAbsPaths.add(resolved.absPath);
    }

    pruneUnreferencedInSlugDir(ref.slug, keepAbsPaths);

    for (const oldSlug of touchedOldSlugs) {
      if (!otherRefs.some((r) => r.slug === oldSlug)) {
        pruneUnreferencedInSlugDir(oldSlug, keepAbsPaths);
      } else {
        pruneEmptySlugDirs(oldSlug);
      }
    }

    return updatedRef;
  };

  const cleanupDeletedReferenceAssets = (
    target: DesignReference,
    remainingRefs: DesignReference[],
  ): void => {
    const remainingUrls = collectReferencedUrls(remainingRefs);
    const urlsToDelete = [
      target.iconUrl,
      ...target.screens.map((s) => s.imageUrl),
    ].filter((url) => Boolean(url) && !remainingUrls.has(url));

    for (const url of urlsToDelete) {
      removeSingleAssetSafe(url);
    }

    // Also remove target.slug dir if no remaining reference uses that slug
    const slugStillInUse = remainingRefs.some((r) => r.slug === target.slug);
    if (!slugStillInUse) {
      const slugDir = path.resolve(baseLibraryDir(), sanitizeSlug(target.slug));
      if (slugDir.startsWith(baseLibraryDir() + path.sep) && fs.existsSync(slugDir)) {
        const hasSharedFile = Array.from(remainingUrls).some((url) => {
          const resolved = resolveLibraryAsset(url);
          return resolved?.slug === target.slug;
        });
        if (!hasSharedFile) {
          fs.rmSync(slugDir, { recursive: true, force: true });
        }
      }
    }
  };

  return {
    name: 'blip-local-admin',
    apply: 'serve',

    configResolved(config) {
      rootDir = config.root;
      libraryPath = path.join(rootDir, 'public', 'data', 'library.json');
      captureManager = new CaptureManager(rootDir);
    },

    configureServer(server) {
      server.httpServer?.on('close', () => {
        void captureManager.closeInteractiveSession();
      });

      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url ?? '';
        const pathname = rawUrl.split('?')[0] ?? '';

        if (!pathname.startsWith('/api/admin')) {
          next();
          return;
        }

        if (!isLoopbackRequest(req)) {
          sendJson(res, 403, { error: 'Admin API is only accessible from localhost.' });
          return;
        }

        const method = (req.method ?? 'GET').toUpperCase();

        try {
          if (pathname === '/api/admin/auth/status' && method === 'GET') {
            const configured = getConfiguredPassword().length > 0;
            sendJson(res, 200, {
              authenticated: isAuthenticated(req),
              passwordConfigured: configured,
            });
            return;
          }

          if (pathname === '/api/admin/auth/login' && method === 'POST') {
            const expected = getConfiguredPassword();
            if (!expected) {
              sendJson(res, 500, {
                error: 'ADMIN_PASSWORD is missing in .env. Set it and retry.',
              });
              return;
            }
            const body = await readJsonBody<{ password?: string }>(req);
            if (!body.password || !timingSafePasswordMatch(expected, body.password)) {
              sendJson(res, 401, { error: 'Incorrect admin password.' });
              return;
            }
            const token = crypto.randomBytes(32).toString('hex');
            activeSessions.add(token);
            res.setHeader(
              'Set-Cookie',
              `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/`,
            );
            sendJson(res, 200, { ok: true });
            return;
          }

          if (pathname === '/api/admin/auth/logout' && method === 'POST') {
            const cookies = parseCookies(req.headers.cookie);
            if (cookies[COOKIE_NAME]) {
              activeSessions.delete(cookies[COOKIE_NAME]);
            }
            res.setHeader(
              'Set-Cookie',
              `${COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`,
            );
            sendJson(res, 200, { ok: true });
            return;
          }

          if (!isAuthenticated(req)) {
            sendJson(res, 401, { error: 'Authentication required.' });
            return;
          }

          if (pathname === '/api/admin/library' && method === 'GET') {
            sendJson(res, 200, readLibrary());
            return;
          }

          if (pathname === '/api/admin/taxonomy' && method === 'PUT') {
            const body = await readJsonBody<TaxonomyConfig>(req);
            const lib = readLibrary();
            lib.taxonomy = {
              categories: Array.from(new Set(body.categories.map((x) => x.trim()).filter(Boolean))),
              screenTypes: Array.from(new Set(body.screenTypes.map((x) => x.trim()).filter(Boolean))),
              uiElements: Array.from(new Set(body.uiElements.map((x) => x.trim()).filter(Boolean))),
              flows: Array.from(new Set(body.flows.map((x) => x.trim()).filter(Boolean))),
            };
            writeLibrary(lib);
            sendJson(res, 200, lib);
            return;
          }

          if (pathname === '/api/admin/references' && method === 'POST') {
            const incoming = await readJsonBody<DesignReference>(req, MAX_REFERENCE_BODY_BYTES);
            if (!incoming.name?.trim()) {
              sendJson(res, 400, { error: 'Name is required.' });
              return;
            }

            const lib = readLibrary();
            const now = new Date().toISOString();

            const normalizedSlug = sanitizeSlug(incoming.slug || incoming.name);
            const existingIdx = lib.references.findIndex((r) => r.id === incoming.id);
            const existingRef = existingIdx >= 0 ? lib.references[existingIdx] : undefined;
            const otherRefs =
              existingIdx >= 0
                ? lib.references.filter((_, idx) => idx !== existingIdx)
                : lib.references;

            let finalSlug = normalizedSlug;
            const taken = new Set(otherRefs.map((r) => r.slug));
            let counter = 2;
            while (taken.has(finalSlug)) {
              finalSlug = `${normalizedSlug}-${counter}`;
              counter += 1;
            }

            const sanitizedIncoming = { ...incoming } as DesignReference & {
              kind?: unknown;
              platforms?: unknown;
            };
            const legacyPlatform = Array.isArray(sanitizedIncoming.platforms)
              ? sanitizedIncoming.platforms[0]
              : undefined;
            delete sanitizedIncoming.kind;
            delete sanitizedIncoming.platforms;

            const resolvedPlatform: PlatformKind =
              (sanitizedIncoming.platform ?? legacyPlatform) === 'iOS' ? 'iOS' : 'Web';

            const baseCleanedRef: DesignReference = {
              ...sanitizedIncoming,
              id: incoming.id || `ref-${crypto.randomUUID().slice(0, 8)}`,
              slug: finalSlug,
              name: incoming.name.trim(),
              tagline: (incoming.tagline ?? '').trim(),
              url: (incoming.url ?? '').trim(),
              platform: resolvedPlatform,
              categories: (Array.isArray(incoming.categories) ? incoming.categories : []).filter(Boolean),
              iconUrl: incoming.iconUrl ?? '',
              screens: (Array.isArray(incoming.screens) ? incoming.screens : []).map((s) => ({
                ...s,
                platform: resolvedPlatform,
              })),
              flowGroups: incoming.flowGroups ?? [],
              createdAt: incoming.createdAt || now,
              updatedAt: now,
            };

            const { reference: materializedRef, writtenAbsPaths } =
              materializePendingAssets(baseCleanedRef);

            try {
              const cleanedRef = relocateAndPruneReferenceAssets(
                materializedRef,
                otherRefs,
                existingRef?.slug,
              );

              if (existingIdx >= 0) {
                lib.references[existingIdx] = cleanedRef;
              } else {
                lib.references.unshift(cleanedRef);
              }

              lib.taxonomy = mergeTaxonomyFromReference(lib.taxonomy, cleanedRef);
              writeLibrary(lib);
              sendJson(res, 200, { reference: cleanedRef, library: lib });
              return;
            } catch (err) {
              for (const writtenPath of writtenAbsPaths) {
                fs.rmSync(writtenPath, { force: true });
              }
              pruneEmptySlugDirs(finalSlug);
              throw err;
            }
          }

          if (pathname.startsWith('/api/admin/references/') && method === 'DELETE') {
            const targetId = decodeURIComponent(pathname.replace('/api/admin/references/', ''));
            const lib = readLibrary();
            const target = lib.references.find((r) => r.id === targetId);
            if (!target) {
              sendJson(res, 404, { error: 'Reference not found.' });
              return;
            }
            lib.references = lib.references.filter((r) => r.id !== targetId);
            writeLibrary(lib);
            cleanupDeletedReferenceAssets(target, lib.references);
            sendJson(res, 200, { ok: true, library: lib });
            return;
          }

          if (pathname === '/api/admin/capture/quick' && method === 'POST') {
            const body = await readJsonBody<{
              url: string;
              slug?: string;
              includeMobile?: boolean;
              fullPage?: boolean;
            }>(req);
            const result = await captureManager.quickCapture(body);
            sendJson(res, 200, result);
            return;
          }

          if (pathname === '/api/admin/capture/session' && method === 'GET') {
            const status = await captureManager.getInteractiveStatus();
            sendJson(res, 200, status);
            return;
          }

          if (pathname === '/api/admin/capture/session/start' && method === 'POST') {
            const body = await readJsonBody<{
              url: string;
              slug?: string;
              persistentProfile?: boolean;
            }>(req);
            const status = await captureManager.startInteractiveSession(body);
            sendJson(res, 200, status);
            return;
          }

          if (pathname === '/api/admin/capture/session/snap' && method === 'POST') {
            const body = await readJsonBody<{
              slug?: string;
              viewport?: 'desktop' | 'mobile' | 'fullpage';
              platform?: PlatformKind;
              title?: string;
            }>(req);
            const snapped = await captureManager.snapInteractiveScreen(body);
            sendJson(res, 200, snapped);
            return;
          }

          if (pathname === '/api/admin/capture/session/close' && method === 'POST') {
            await captureManager.closeInteractiveSession();
            sendJson(res, 200, { active: false });
            return;
          }

          if (pathname === '/api/admin/capture/session/clear-profile' && method === 'POST') {
            await captureManager.closeInteractiveSession();
            captureManager.clearPersistentProfile();
            sendJson(res, 200, { ok: true });
            return;
          }

          sendJson(res, 404, { error: 'Unknown admin endpoint.' });
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Unexpected server error.';
          sendJson(res, 400, { error: message });
        }
      });
    },
  };
}
