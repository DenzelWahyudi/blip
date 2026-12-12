import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import { chromium } from 'playwright';
import type { Browser, BrowserContext, Page } from 'playwright';
import type {
  CaptureMetadataSuggestion,
  CapturedScreenDraft,
  InteractiveSessionState,
  PlatformKind,
  QuickCaptureResponse,
  ViewportKind,
} from '../src/types/library.ts';

interface DomSnapshot {
  title: string;
  siteName: string;
  description: string;
  canonicalUrl: string;
  h1: string;
  bodySample: string;
  iconCandidates: Array<{ href: string; rel: string; sizes: string }>;
  signals: {
    hasPasswordInput: boolean;
    hasSearchInput: boolean;
    hasSidebar: boolean;
    hasTopNav: boolean;
    hasTable: boolean;
    hasDialog: boolean;
    hasProgress: boolean;
    hasTabs: boolean;
    hasCharts: boolean;
    cardCount: number;
  };
}

interface ActiveInteractiveSession {
  sessionId: string;
  slug: string;
  persistentProfile: boolean;
  context: BrowserContext;
  pages: Page[];
  browser?: Browser;
}

const BROWSER_CHANNELS: Array<'chrome' | 'msedge' | undefined> = ['chrome', 'msedge', undefined];
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const IMAGE_MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  gif: 'image/gif',
  avif: 'image/avif',
};

export function bufferToImageDataUrl(buffer: Buffer, ext: string): string {
  const normalizedExt = ext === 'jpeg' ? 'jpg' : ext.toLowerCase();
  const mime = IMAGE_MIME_BY_EXT[normalizedExt] ?? 'image/png';
  return `data:${mime};base64,${buffer.toString('base64')}`;
}

export function parseImageDataUrl(dataUrl: string): { buffer: Buffer; ext: string } {
  const match = dataUrl.match(
    /^data:image\/(png|jpeg|jpg|webp|gif|avif|svg\+xml|x-icon|vnd\.microsoft\.icon)(?:;[^;,]+)*;base64,(.+)$/i,
  );
  if (!match) {
    throw new Error('Invalid image data URL. Supported formats: PNG, JPG, WebP, SVG, ICO, GIF, AVIF.');
  }
  const subtype = match[1].toLowerCase();
  const rawBase64 = match[2];
  const ext =
    subtype === 'svg+xml'
      ? 'svg'
      : subtype === 'jpeg'
        ? 'jpg'
        : subtype === 'x-icon' || subtype === 'vnd.microsoft.icon'
          ? 'ico'
          : subtype;

  const buffer = Buffer.from(rawBase64, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    throw new Error('Image must be non-empty and under 20 MB.');
  }
  return { buffer, ext };
}

export function sanitizeSlug(input: string): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || `site-${Date.now()}`;
}

export function normalizeTargetUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Please enter a website URL.');
  }
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const parsed = new URL(withProtocol);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are supported.');
  }
  return parsed.toString();
}

function cleanBrandName(rawTitle: string, siteName: string, parsedUrl: URL): string {
  if (siteName && siteName.length <= 32) {
    return siteName.trim();
  }
  const primary = rawTitle.split(/\s+[|\-–—:]\s+/)[0]?.trim();
  if (primary && primary.length >= 2 && primary.length <= 36) {
    return primary;
  }
  const host = parsedUrl.hostname.replace(/^www\./, '').split('.')[0] ?? 'Website';
  return host.charAt(0).toUpperCase() + host.slice(1);
}

function inferHeuristics(urlStr: string, dom: DomSnapshot): {
  categories: string[];
  screenTypes: string[];
  uiElements: string[];
  flow?: string;
} {
  const parsed = new URL(urlStr);
  const fullText = `${parsed.hostname} ${parsed.pathname} ${dom.title} ${dom.description} ${dom.h1} ${dom.bodySample}`.toLowerCase();
  const pathText = `${parsed.hostname} ${parsed.pathname}`.toLowerCase();

  const categories = new Set<string>();
  if (/\b(bank|pay|fintech|wallet|currency|invoice|card|trading|crypto|finance)\b/.test(fullText)) {
    categories.add('Finance');
  }
  if (/\b(shop|store|commerce|cart|checkout|merchant|product|retail)\b/.test(fullText)) {
    categories.add('Shopping');
  }
  if (/\b(learn|course|school|student|lesson|quiz|education|academy)\b/.test(fullText)) {
    categories.add('Education');
  }
  if (/\b(health|fitness|workout|sleep|meditat|wellness|nutrition)\b/.test(fullText)) {
    categories.add('Health & Fitness');
  }
  if (/\b(api|sdk|developer|github|git|code|deploy|cli|cloud|observability)\b/.test(fullText)) {
    categories.add('Developer Tools');
  }
  if (/\b(ai|agent|llm|copilot|prompt|model|generative|automation)\b/.test(fullText)) {
    categories.add('AI');
  }
  if (/\b(task|project|note|calendar|workflow|team|collab|crm|workspace)\b/.test(fullText)) {
    categories.add('Productivity');
  }
  if (categories.size === 0 || /\b(crm|b2b|saas|analytics|revenue|enterprise|business)\b/.test(fullText)) {
    categories.add('Business');
  }

  const screenTypes = new Set<string>();
  if (dom.signals.hasPasswordInput || /\b(login|sign-in|signin|auth|sso)\b/.test(pathText)) {
    screenTypes.add('Login');
  }
  if (/\b(pricing|plans|billing|upgrade)\b/.test(pathText)) {
    screenTypes.add('Pricing');
  }
  if (/\b(onboard|welcome|setup|getting-started)\b/.test(pathText)) {
    screenTypes.add('Onboarding');
  }
  if (/\b(settings|preferences|account|profile)\b/.test(pathText)) {
    screenTypes.add('Settings');
  }
  if (dom.signals.hasSidebar || /\b(dashboard|overview|workspace|analytics)\b/.test(pathText)) {
    screenTypes.add('Dashboard');
  }
  if (dom.signals.hasCharts) {
    screenTypes.add('Charts');
  }
  if (dom.signals.hasSearchInput || dom.signals.hasTable || /\b(search|explore|browse|orders|catalog)\b/.test(pathText)) {
    screenTypes.add('Filter & Sort');
  }
  if (screenTypes.size === 0 || parsed.pathname === '/' || parsed.pathname === '') {
    screenTypes.add('Home');
  }

  const uiElements = new Set<string>();
  if (dom.signals.hasTopNav) uiElements.add('Navigation Menu');
  if (dom.signals.hasSidebar) uiElements.add('Side Navigation');
  if (dom.signals.cardCount >= 2) uiElements.add('Card');
  if (dom.signals.hasDialog) uiElements.add('Dialog');
  if (dom.signals.hasTable) uiElements.add('Table');
  if (dom.signals.hasProgress) uiElements.add('Progress Indicator');
  if (dom.signals.hasTabs) uiElements.add('Tabs');

  let flow: string | undefined;
  if (screenTypes.has('Login')) flow = 'Logging In';
  else if (screenTypes.has('Onboarding') || screenTypes.has('Settings') || screenTypes.has('Pricing')) flow = 'Setting Up';
  else if (screenTypes.has('Charts') || screenTypes.has('Dashboard')) flow = 'Reporting';
  else if (/\b(chat|message|inbox|send)\b/.test(fullText)) flow = 'Chatting & Sending';
  else if (screenTypes.has('Filter & Sort') || dom.signals.hasSearchInput) flow = 'Searching & Finding';

  return {
    categories: Array.from(categories).slice(0, 3),
    screenTypes: Array.from(screenTypes).slice(0, 3),
    uiElements: Array.from(uiElements).slice(0, 5),
    flow,
  };
}

interface DomElementLike {
  tagName: string;
  textContent: string | null;
  getAttribute(name: string): string | null;
}

interface DomDocumentLike {
  title: string;
  body?: { innerText?: string } | null;
  querySelector(selector: string): DomElementLike | null;
  querySelectorAll(selector: string): ArrayLike<DomElementLike>;
}

async function inspectDom(page: Page): Promise<DomSnapshot> {
  return page.evaluate(() => {
    const doc = (globalThis as unknown as { document: DomDocumentLike }).document;
    const getMeta = (selector: string) =>
      doc.querySelector(selector)?.getAttribute('content')?.trim() ?? '';

    const iconCandidates = Array.from(
      doc.querySelectorAll('link[rel*="icon"], link[rel="apple-touch-icon"], meta[property="og:image"]'),
    )
      .map((el) => {
        if (el.tagName.toLowerCase() === 'meta') {
          return {
            href: el.getAttribute('content') ?? '',
            rel: 'og:image',
            sizes: '',
          };
        }
        return {
          href: el.getAttribute('href') ?? '',
          rel: el.getAttribute('rel') ?? '',
          sizes: el.getAttribute('sizes') ?? '',
        };
      })
      .filter((item) => item.href.trim().length > 0);

    const h1 = doc.querySelector('h1')?.textContent?.trim() ?? '';
    const bodySample = (doc.body?.innerText ?? '').replace(/\s+/g, ' ').slice(0, 800);

    const hasPasswordInput = Boolean(doc.querySelector('input[type="password"]'));
    const hasSearchInput = Boolean(
      doc.querySelector('input[type="search"], input[placeholder*="Search" i], [role="search"]'),
    );
    const hasSidebar = Boolean(
      doc.querySelector('aside, [class*="sidebar" i], [data-testid*="sidebar" i]'),
    );
    const hasTopNav = Boolean(doc.querySelector('header nav, nav'));
    const hasTable = Boolean(doc.querySelector('table, [role="grid"], [role="table"]'));
    const hasDialog = Boolean(doc.querySelector('dialog[open], [role="dialog"]'));
    const hasProgress = Boolean(doc.querySelector('progress, [role="progressbar"]'));
    const hasTabs = Boolean(doc.querySelector('[role="tablist"]'));
    const hasCharts = Boolean(
      doc.querySelector('canvas, [class*="chart" i], [class*="recharts" i], svg path[d*="C"]'),
    );
    const cardCount = doc.querySelectorAll('[class*="card" i], article').length;

    return {
      title: doc.title.trim(),
      siteName: getMeta('meta[property="og:site_name"]'),
      description:
        getMeta('meta[name="description"]') || getMeta('meta[property="og:description"]'),
      canonicalUrl:
        doc.querySelector('link[rel="canonical"]')?.getAttribute('href')?.trim() ?? '',
      h1,
      bodySample,
      iconCandidates,
      signals: {
        hasPasswordInput,
        hasSearchInput,
        hasSidebar,
        hasTopNav,
        hasTable,
        hasDialog,
        hasProgress,
        hasTabs,
        hasCharts,
        cardCount,
      },
    };
  });
}

function pickBestIconUrl(pageUrl: string, candidates: DomSnapshot['iconCandidates']): string[] {
  const scored = candidates
    .map((c) => {
      let score = 0;
      const rel = c.rel.toLowerCase();
      if (rel.includes('apple-touch-icon')) score += 60;
      else if (rel === 'icon' || rel.includes('shortcut')) score += 40;
      else if (rel === 'og:image') score += 10;

      if (/svg/i.test(c.href)) score += 30;
      const sizeMatch = c.sizes.match(/(\d+)x\d+/);
      if (sizeMatch) {
        score += Math.min(Number(sizeMatch[1]) / 4, 50);
      }
      try {
        const resolved = new URL(c.href, pageUrl).toString();
        return { url: resolved, score };
      } catch {
        return null;
      }
    })
    .filter((x): x is { url: string; score: number } => Boolean(x))
    .sort((a, b) => b.score - a.score);

  const fallback = new URL('/favicon.ico', pageUrl).toString();
  const urls = scored.map((s) => s.url);
  if (!urls.includes(fallback)) urls.push(fallback);
  return urls;
}

function extFromContentType(contentType: string, urlStr: string): string {
  const ct = contentType.toLowerCase();
  if (ct.includes('svg')) return 'svg';
  if (ct.includes('png')) return 'png';
  if (ct.includes('webp')) return 'webp';
  if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpg';
  if (ct.includes('icon') || ct.includes('x-icon')) return 'ico';
  const extMatch = new URL(urlStr).pathname.match(/\.(svg|png|webp|jpg|jpeg|ico)$/i);
  const ext = extMatch ? extMatch[1].toLowerCase() : 'png';
  return ext === 'jpeg' ? 'jpg' : ext;
}

async function downloadIconAsDataUrl(
  context: BrowserContext,
  pageUrl: string,
  candidates: DomSnapshot['iconCandidates'],
): Promise<string | undefined> {
  const urls = pickBestIconUrl(pageUrl, candidates);

  for (const candidateUrl of urls.slice(0, 4)) {
    try {
      const response = await context.request.get(candidateUrl, { timeout: 6000 });
      if (!response.ok()) continue;
      const headers = response.headers();
      const ct = headers['content-type'] ?? '';
      if (!ct.includes('image') && !candidateUrl.endsWith('.ico') && !candidateUrl.endsWith('.svg')) {
        continue;
      }
      const buffer = await response.body();
      if (buffer.length < 64 || buffer.length > 2 * 1024 * 1024) continue;
      const ext = extFromContentType(ct, candidateUrl);
      return bufferToImageDataUrl(buffer, ext);
    } catch {
      // Try next icon candidate
    }
  }
  return undefined;
}

async function settlePage(page: Page): Promise<void> {
  try {
    await page.waitForLoadState('networkidle', { timeout: 5500 });
  } catch {
    // Analytics/streaming sites often keep connections open; proceed smoothly.
  }
  await page.waitForTimeout(550);
}

async function launchBrowserWithFallback(headless: boolean): Promise<Browser> {
  let lastError: unknown;
  for (const channel of BROWSER_CHANNELS) {
    try {
      return await chromium.launch({
        headless,
        channel,
        args: ['--disable-blink-features=AutomationControlled'],
      });
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Unable to launch Chromium/Chrome/Edge.');
}

async function launchPersistentWithFallback(userDataDir: string): Promise<BrowserContext> {
  let lastError: unknown;
  for (const channel of BROWSER_CHANNELS) {
    try {
      return await chromium.launchPersistentContext(userDataDir, {
        headless: false,
        channel,
        viewport: { width: 1440, height: 900 },
        args: ['--disable-blink-features=AutomationControlled'],
      });
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('Unable to launch interactive browser window.');
}

export class CaptureManager {
  private readonly rootDir: string;
  private activeSession: ActiveInteractiveSession | null = null;

  constructor(rootDir: string) {
    this.rootDir = rootDir;
  }

  private buildMetadataSuggestion(
    pageUrl: string,
    dom: DomSnapshot,
    heuristics: ReturnType<typeof inferHeuristics>,
    iconUrl?: string,
  ): CaptureMetadataSuggestion {
    const parsed = new URL(pageUrl);
    const name = cleanBrandName(dom.title, dom.siteName, parsed);
    const rawDesc = dom.description || dom.h1 || `${name} web experience`;
    const tagline = rawDesc.replace(/\s+/g, ' ').trim().slice(0, 140);
    return {
      name,
      tagline,
      canonicalUrl: dom.canonicalUrl || pageUrl,
      suggestedCategories: heuristics.categories,
      iconUrl,
    };
  }

  async quickCapture(options: {
    url: string;
    slug?: string;
    includeMobile?: boolean;
    fullPage?: boolean;
  }): Promise<QuickCaptureResponse> {
    const targetUrl = normalizeTargetUrl(options.url);
    const parsed = new URL(targetUrl);

    const browser = await launchBrowserWithFallback(true);
    try {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1,
      });
      const page = await context.newPage();
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await settlePage(page);

      const finalUrl = page.url();
      const dom = await inspectDom(page);
      const heuristics = inferHeuristics(finalUrl, dom);
      const iconUrl = await downloadIconAsDataUrl(context, finalUrl, dom.iconCandidates);

      const desktopBuffer = await page.screenshot({
        fullPage: Boolean(options.fullPage),
      });

      const screens: CapturedScreenDraft[] = [
        {
          tempId: crypto.randomUUID(),
          title: dom.h1 || dom.title || `${cleanBrandName(dom.title, dom.siteName, parsed)} Screen`,
          imageUrl: bufferToImageDataUrl(desktopBuffer, 'png'),
          platform: 'Web',
          viewport: options.fullPage ? 'fullpage' : 'desktop',
          sourceUrl: finalUrl,
          suggestedScreenTypes: heuristics.screenTypes,
          suggestedUiElements: heuristics.uiElements,
          suggestedFlow: heuristics.flow,
        },
      ];

      if (options.includeMobile) {
        const mobileContext = await browser.newContext({
          viewport: { width: 390, height: 844 },
          isMobile: true,
          hasTouch: true,
        });
        try {
          const mobilePage = await mobileContext.newPage();
          await mobilePage.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
          await settlePage(mobilePage);
          const mobileBuffer = await mobilePage.screenshot({
            fullPage: false,
          });
          screens.push({
            tempId: crypto.randomUUID(),
            title: `${dom.title || cleanBrandName(dom.title, dom.siteName, parsed)} (Mobile)`,
            imageUrl: bufferToImageDataUrl(mobileBuffer, 'png'),
            platform: 'Web',
            viewport: 'mobile',
            sourceUrl: mobilePage.url(),
            suggestedScreenTypes: heuristics.screenTypes,
            suggestedUiElements: heuristics.uiElements,
            suggestedFlow: heuristics.flow,
          });
        } finally {
          await mobileContext.close();
        }
      }

      return {
        metadata: this.buildMetadataSuggestion(finalUrl, dom, heuristics, iconUrl),
        screens,
      };
    } finally {
      await browser.close();
    }
  }

  private getCurrentInteractivePage(): Page | null {
    if (!this.activeSession) return null;
    const openPages = this.activeSession.pages.filter((p) => !p.isClosed());
    this.activeSession.pages = openPages;
    if (openPages.length === 0) return null;
    return openPages[openPages.length - 1] ?? null;
  }

  async getInteractiveStatus(): Promise<InteractiveSessionState> {
    const page = this.getCurrentInteractivePage();
    if (!this.activeSession || !page) {
      this.activeSession = null;
      return { active: false };
    }
    let currentUrl = '';
    let currentTitle = '';
    try {
      currentUrl = page.url();
      currentTitle = await page.title();
    } catch {
      // Page might be mid-navigation
    }
    return {
      active: true,
      sessionId: this.activeSession.sessionId,
      currentUrl,
      currentTitle,
      persistentProfile: this.activeSession.persistentProfile,
      slug: this.activeSession.slug,
    };
  }

  async startInteractiveSession(options: {
    url: string;
    slug?: string;
    persistentProfile?: boolean;
  }): Promise<InteractiveSessionState> {
    await this.closeInteractiveSession();

    const targetUrl = normalizeTargetUrl(options.url);
    const parsed = new URL(targetUrl);
    const slug = sanitizeSlug(options.slug || parsed.hostname);
    const persistent = options.persistentProfile !== false;

    let context: BrowserContext;
    let browser: Browser | undefined;

    if (persistent) {
      const profileDir = path.join(this.rootDir, '.blip-auth', 'default');
      fs.mkdirSync(profileDir, { recursive: true });
      context = await launchPersistentWithFallback(profileDir);
    } else {
      browser = await launchBrowserWithFallback(false);
      context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
      });
    }

    const existingPages = context.pages();
    const firstPage = existingPages[0] ?? (await context.newPage());
    const session: ActiveInteractiveSession = {
      sessionId: crypto.randomUUID(),
      slug,
      persistentProfile: persistent,
      context,
      pages: [firstPage, ...existingPages.slice(1)],
      browser,
    };

    context.on('page', (newPage) => {
      session.pages.push(newPage);
      newPage.on('close', () => {
        session.pages = session.pages.filter((p) => p !== newPage && !p.isClosed());
      });
    });

    context.on('close', () => {
      if (this.activeSession?.sessionId === session.sessionId) {
        this.activeSession = null;
      }
    });

    this.activeSession = session;
    await firstPage.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => undefined);
    return this.getInteractiveStatus();
  }

  async snapInteractiveScreen(options: {
    slug?: string;
    viewport?: ViewportKind;
    platform?: PlatformKind;
    title?: string;
  }): Promise<{ metadata: CaptureMetadataSuggestion; screen: CapturedScreenDraft }> {
    const page = this.getCurrentInteractivePage();
    if (!this.activeSession || !page) {
      throw new Error('No active browser capture session. Launch the browser first.');
    }

    const viewportMode: ViewportKind = options.viewport ?? 'desktop';

    const originalSize = page.viewportSize();
    if (viewportMode === 'mobile') {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(350);
    } else if (!originalSize || originalSize.width < 1200) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForTimeout(250);
    }

    const currentUrl = page.url();
    const dom = await inspectDom(page);
    const heuristics = inferHeuristics(currentUrl, dom);
    const iconUrl = await downloadIconAsDataUrl(
      this.activeSession.context,
      currentUrl,
      dom.iconCandidates,
    );

    const screenshotBuffer = await page.screenshot({
      fullPage: viewportMode === 'fullpage',
    });

    if (viewportMode === 'mobile' && originalSize) {
      await page.setViewportSize(originalSize);
    }

    const parsed = new URL(currentUrl);
    const fallbackTitle = dom.h1 || dom.title || cleanBrandName(dom.title, dom.siteName, parsed);

    return {
      metadata: this.buildMetadataSuggestion(currentUrl, dom, heuristics, iconUrl),
      screen: {
        tempId: crypto.randomUUID(),
        title: options.title?.trim() || (viewportMode === 'mobile' ? `${fallbackTitle} (Mobile)` : fallbackTitle),
        imageUrl: bufferToImageDataUrl(screenshotBuffer, 'png'),
        platform: options.platform ?? 'Web',
        viewport: viewportMode,
        sourceUrl: currentUrl,
        suggestedScreenTypes: heuristics.screenTypes,
        suggestedUiElements: heuristics.uiElements,
        suggestedFlow: heuristics.flow,
      },
    };
  }

  async closeInteractiveSession(): Promise<void> {
    const current = this.activeSession;
    this.activeSession = null;
    if (!current) return;
    try {
      await current.context.close();
    } catch {
      // Ignore already-closed context
    }
    if (current.browser) {
      try {
        await current.browser.close();
      } catch {
        // Ignore already-closed browser
      }
    }
  }

  clearPersistentProfile(): void {
    const profileDir = path.join(this.rootDir, '.blip-auth');
    if (fs.existsSync(profileDir)) {
      fs.rmSync(profileDir, { recursive: true, force: true });
    }
  }
}
