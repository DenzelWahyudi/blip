# blip

A curated Web & iOS UI/UX design reference library and local browser capture studio.

`blip` serves a static, searchable catalog of app screenshots, UI patterns, and user flows from `public/data/library.json` and `public/library/`, paired with a localhost-only Admin & Capture Studio available during development (`npm run dev`).

## Features

### Public Library
- **Taxonomy Discovery Matrix**: Four-column interactive tag matrix on the home page (`Categories`, `Screens`, `UI Elements`, and `Flows`) with expandable tag lists (`Show all tags` / `Show fewer tags`).
- **Multi-Facet Filtering & Sorting**: Filter by platform (`Web` / `iOS`), multi-select inline dropdowns or the two-column **Filter Library** modal, and sort by `Latest`, `Featured`, or `A–Z`.
- **Global Search (`⌘K` / `Ctrl+K`)**: Instant search modal matching across taxonomy tags, apps/sites, and individual screen titles, screen types, UI elements, and flows.
- **Reference Detail View (`/app/:slug`)**: Dedicated page for each entry featuring its icon, tagline, platform, categories, external link, share link copy, and `Screens`, `UI Elements` (with frequency counts), and `Flows` (curated step-by-step `flowGroups` and flow-tagged screens) tabs, plus screen-type and `Highlights` filters.
- **Full-Screen Lightbox**: Inspect screens with keyboard navigation (`←`, `→`, `Esc`), zoom toggle, image/URL copy, file download, bookmarking, and a metadata sidebar (viewport, captured URL, notes, screen types, UI elements, and flow).
- **Local Bookmarks & Theme**: Save apps/sites or individual screens in the slide-over **Saved Bookmarks** drawer (`localStorage` key `blip_saved_v1`, no account required) and switch between dark (default) and light themes (`blip_theme`).

### Local Admin & Capture Studio (`/admin`)
Available exclusively on `localhost` when running the Vite dev server (`npm run dev`). Production builds strip `/admin` and all `/api/admin/*` routes.

- **Localhost & Password Protected**: Requests to `/api/admin/*` are restricted to loopback addresses (`127.0.0.1` / `::1`) and authenticated against `ADMIN_PASSWORD` from `.env` via HTTP-only `SameSite=Strict` session cookies.
- **Quick Auto-Capture**: Uses Playwright to open a target URL headlessly, inspect DOM metadata (title, description, canonical URL, favicon/apple-touch-icon/OG image), infer heuristic tags (categories, screen types, UI elements, flow), and capture desktop (`1440×900`), optional full-page, and optional mobile (`390×844`) screenshots.
- **Interactive Browser Studio**: Launches a headed browser window so you can log in or navigate through authenticated flows manually, optionally persisting session cookies/storage locally in `.blip-auth/default` (gitignored), and snap Desktop (`1440×900`), Mobile (`390×844`), or Full Page screenshots on demand.
- **Reference, Screen & Flow Curation**:
  - Create, edit, and delete references with auto-generated slugs and `Featured` toggles.
  - Upload custom icons or screen images manually (`PNG`, `JPG`, `WebP`, `SVG`, `ICO`, `GIF`, `AVIF`, up to 20 MB).
  - Reorder screens, assign a card cover (`featuredScreenId`), highlight key screens, and build ordered multi-step `FlowGroup` sequences.
  - Edit global taxonomy tags across `Categories`, `Screen Types`, `UI Elements`, and `Flows`.
  - Review itemized pre-save change diffs before committing edits.
- **Atomic File Storage**: Writes catalog updates atomically to `public/data/library.json` and automatically writes, relocates (on slug change), and prunes unused media files under `public/library/<slug>/`.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8 (with `babel-plugin-react-compiler`), Tailwind CSS v4 (`@tailwindcss/vite`), Lucide React
- **Local Capture & Dev Backend**: Vite dev server middleware (`server/adminPlugin.ts`) + Playwright (`server/captureManager.ts`)
- **Tooling & Hosting**: ESLint 10, `typescript-eslint`, static SPA deployment configured for Vercel (`vercel.json`)

## Getting Started

### Prerequisites
- Node.js (with `npm`)
- For Playwright captures in the local Admin Dashboard: Google Chrome, Microsoft Edge, or Playwright's Chromium browser. `CaptureManager` attempts `'chrome'`, then `'msedge'`, and falls back to Playwright's bundled Chromium.

### 1. Install dependencies

```bash
npm install
```

If neither Chrome nor Edge is installed locally and you want to use browser capture, install Playwright's Chromium binary:

```bash
npx playwright install chromium
```

### 2. Configure local Admin access (optional)

Copy `.env.example` to `.env` and set a password for `/admin`:

```bash
cp .env.example .env
```

```env
# Local-only password for accessing the Admin Dashboard at /admin during `npm run dev`.
# Do NOT prefix with VITE_ so it is never bundled into client assets.
ADMIN_PASSWORD=changeme
```

### 3. Run the development server

```bash
npm run dev
```

Vite serves the app on `http://localhost:5173` (or the next available port). When running in dev mode, an **Admin** button appears in the navbar linking to `/admin`.

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts the Vite dev server on `localhost` with the local Admin API enabled |
| `npm run build` | Type-checks (`tsc -b`) and builds the static production bundle into `dist/` |
| `npm run lint` | Runs ESLint across the codebase |
| `npm run preview` | Previews the production build locally via Vite |

## Project Structure

```text
blip/
├── public/
│   ├── data/library.json       # Catalog data (taxonomy + design references)
│   ├── library/<slug>/         # Reference icons and screens/ screenshots
│   └── favicon.svg
├── server/
│   ├── adminPlugin.ts          # Dev-only Vite middleware for /api/admin/* & asset persistence
│   └── captureManager.ts       # Playwright quick & interactive browser capture manager
├── src/
│   ├── admin/
│   │   ├── AdminPage.tsx       # Local Admin & Capture Studio UI (/admin)
│   │   ├── ChangesPanel.tsx    # Itemized pre-save diff display
│   │   ├── adminApi.ts         # Client wrapper for /api/admin/* endpoints
│   │   ├── referenceDiff.ts    # Diffing for reference metadata, screens, and flows
│   │   └── taxonomyDiff.ts     # Diffing for global taxonomy lists
│   ├── components/
│   │   ├── FilterTagDropdowns.tsx
│   │   ├── FilterToolbar.tsx
│   │   ├── Navbar.tsx
│   │   ├── ReferenceDetail.tsx
│   │   ├── ReferenceGrid.tsx
│   │   ├── SavedDrawer.tsx
│   │   ├── ScreenLightbox.tsx
│   │   ├── SearchModal.tsx
│   │   └── TaxonomyMatrix.tsx
│   ├── lib/libraryApi.ts       # Catalog fetching, filtering, theme & bookmark persistence
│   ├── types/library.ts        # Shared TypeScript data models
│   ├── App.tsx                 # Client router and top-level state
│   ├── index.css               # Tailwind CSS v4 entry and theme utilities
│   └── main.tsx
├── .env.example                # Sample local ADMIN_PASSWORD configuration
├── vercel.json                 # SPA rewrite rule for static hosting
└── vite.config.ts              # Vite + React Compiler + Tailwind v4 + localAdminPlugin
```

## Data Model & Deployment

All public catalog data lives in `public/data/library.json` (schema version `1`) alongside static assets in `public/library/`. Any changes made in the local `/admin` studio modify those files directly in your working tree so they can be committed and deployed as a static site.

- `npm run build` outputs a purely static SPA to `dist/` with `AdminPage` excluded (`import.meta.env.DEV` guard) and `localAdminPlugin` disabled (`apply: 'serve'`).
- `vercel.json` rewrites all paths (`/(.*)`) to `/index.html` so direct links such as `/app/<slug>` resolve cleanly on static hosting.
