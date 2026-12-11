import { Bookmark, Moon, Search, ShieldCheck, Sun } from 'lucide-react';
import type { ScopeKind } from '../types/library';

interface NavbarProps {
  scope: 'All' | ScopeKind;
  onScopeChange: (scope: 'All' | ScopeKind) => void;
  onNavigateHome: () => void;
  onOpenSearch: () => void;
  onOpenSaved: () => void;
  savedCount: number;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  searchQuery: string;
  onNavigateAdmin?: () => void;
  isAdminRoute?: boolean;
}

export function Navbar({
  scope,
  onScopeChange,
  onNavigateHome,
  onOpenSearch,
  onOpenSaved,
  savedCount,
  theme,
  onToggleTheme,
  searchQuery,
  onNavigateAdmin,
  isAdminRoute = false,
}: NavbarProps) {
  const scopeTabs: Array<{ label: string; value: 'All' | ScopeKind }> = [
    { label: 'All', value: 'All' },
    { label: 'Apps', value: 'App' },
    { label: 'Sites', value: 'Site' },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-neutral-200/80 bg-[#fafafa]/90 backdrop-blur-md dark:border-neutral-800/80 dark:bg-[#111111]/90">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Left: Brand & Scope Tabs */}
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={onNavigateHome}
            className="flex items-center gap-2.5 text-left transition-opacity hover:opacity-85"
            aria-label="blip home"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-950">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <rect x="3" y="4" width="7" height="16" rx="2" fill="currentColor" />
                <rect x="13" y="4" width="8" height="7" rx="2" fill="currentColor" opacity="0.85" />
                <rect x="13" y="13" width="8" height="7" rx="2" fill="currentColor" opacity="0.55" />
              </svg>
            </span>
            <span className="text-lg font-bold tracking-tight text-neutral-950 dark:text-white">
              blip
            </span>
          </button>

          {!isAdminRoute && (
            <nav className="hidden items-center gap-1 sm:flex" aria-label="Library scope">
              {scopeTabs.map((tab) => {
                const active = scope === tab.value;
                return (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => onScopeChange(tab.value)}
                    className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
                      active
                        ? 'text-neutral-950 dark:text-white'
                        : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          )}
        </div>

        {/* Center: Pill Search Trigger */}
        {!isAdminRoute && (
          <button
            type="button"
            onClick={onOpenSearch}
            className="group flex h-10 w-full max-w-md items-center justify-between gap-3 rounded-full border border-neutral-200 bg-neutral-100/90 px-4 text-sm text-neutral-500 transition-colors hover:border-neutral-300 hover:bg-neutral-200/70 dark:border-neutral-800 dark:bg-[#1c1c1e] dark:text-neutral-400 dark:hover:border-neutral-700 dark:hover:bg-[#232326]"
          >
            <span className="flex items-center gap-2.5 truncate">
              <Search className="h-4 w-4 shrink-0 text-neutral-400 group-hover:text-neutral-600 dark:group-hover:text-neutral-200" />
              <span className="truncate">
                {searchQuery ? searchQuery : 'Search apps, screens, elements...'}
              </span>
            </span>
            <kbd className="hidden rounded-md border border-neutral-300 bg-white px-1.5 py-0.5 text-[11px] font-medium text-neutral-500 sm:inline-block dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-400">
              ⌘K
            </kbd>
          </button>
        )}

        {/* Right: Saved, Theme, Local Admin */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenSaved}
            className="relative flex h-9 items-center gap-2 rounded-full border border-neutral-200 bg-white px-3 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#1c1c1e] dark:text-neutral-200 dark:hover:bg-[#252529]"
            title="Saved bookmarks"
          >
            <Bookmark className="h-4 w-4" />
            <span className="hidden md:inline">Saved</span>
            {savedCount > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-neutral-900 px-1.5 text-[11px] font-semibold text-white dark:bg-white dark:text-neutral-950">
                {savedCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-700 transition-colors hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#1c1c1e] dark:text-neutral-200 dark:hover:bg-[#252529]"
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {import.meta.env.DEV && onNavigateAdmin && (
            <button
              type="button"
              onClick={onNavigateAdmin}
              className={`flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold transition-colors ${
                isAdminRoute
                  ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                  : 'border border-neutral-200 bg-white text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#1c1c1e] dark:text-white dark:hover:bg-[#27272b]'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Admin</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
