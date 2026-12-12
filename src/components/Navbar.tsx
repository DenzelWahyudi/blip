import { Bookmark, Moon, Search, ShieldCheck, Sun } from 'lucide-react';

interface NavbarProps {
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
  return (
    <header className="sticky top-0 z-40 bg-[#fafafa]/90 backdrop-blur-md dark:bg-[#111111]/90">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:h-[72px] sm:px-6 md:grid md:grid-cols-[1fr_minmax(0,460px)_1fr] md:gap-4 lg:px-8">
        {/* Left: Brand */}
        <div className="flex items-center md:justify-self-start">
          <button
            type="button"
            onClick={onNavigateHome}
            className="flex items-center gap-2.5 text-left transition-opacity hover:opacity-80"
            aria-label="blip home"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-neutral-900 text-white dark:bg-white dark:text-neutral-950">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <rect x="3" y="4" width="7" height="16" rx="2" fill="currentColor" />
                <rect x="13" y="4" width="8" height="7" rx="2" fill="currentColor" opacity="0.85" />
                <rect x="13" y="13" width="8" height="7" rx="2" fill="currentColor" opacity="0.55" />
              </svg>
            </span>
            <span className="text-base font-bold tracking-tight text-neutral-950 dark:text-white">
              blip
            </span>
          </button>
        </div>

        {/* Center: Pill Search Trigger */}
        {!isAdminRoute ? (
          <button
            type="button"
            onClick={onOpenSearch}
            className="group flex h-10 w-full max-w-[460px] flex-1 items-center justify-between gap-3 rounded-full bg-neutral-200/75 px-4 text-sm text-neutral-500 transition-colors hover:bg-neutral-200 sm:h-11 md:justify-self-center dark:bg-[#242426] dark:text-neutral-400 dark:hover:bg-[#2d2d30]"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Search className="h-4 w-4 shrink-0 text-neutral-500 transition-colors group-hover:text-neutral-800 dark:text-neutral-300 dark:group-hover:text-white" />
              <span
                className={`truncate ${
                  searchQuery
                    ? 'font-medium text-neutral-900 dark:text-neutral-100'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                {searchQuery ? searchQuery : 'Search apps, screens, elements...'}
              </span>
            </span>
            <kbd className="hidden shrink-0 rounded-md border border-neutral-300/80 bg-white/70 px-1.5 py-0.5 text-[11px] font-medium text-neutral-500 sm:inline-block dark:border-white/10 dark:bg-white/[0.06] dark:text-neutral-400">
              ⌘K
            </kbd>
          </button>
        ) : (
          <div className="hidden md:block" />
        )}

        {/* Right: Saved, Theme, Local Admin */}
        <div className="flex items-center gap-1.5 sm:gap-2 md:justify-self-end">
          <button
            type="button"
            onClick={onOpenSaved}
            className="relative flex h-9 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-200/70 dark:text-neutral-200 dark:hover:bg-white/10"
            title="Saved bookmarks"
          >
            <Bookmark className="h-[18px] w-[18px]" />
            <span className="hidden lg:inline">Saved</span>
            {savedCount > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-neutral-900 px-1.5 text-[11px] font-semibold text-white dark:bg-white dark:text-neutral-950">
                {savedCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="flex h-9 w-9 items-center justify-center rounded-full text-neutral-700 transition-colors hover:bg-neutral-200/70 dark:text-neutral-200 dark:hover:bg-white/10"
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? (
              <Sun className="h-[18px] w-[18px]" />
            ) : (
              <Moon className="h-[18px] w-[18px]" />
            )}
          </button>

          {import.meta.env.DEV && onNavigateAdmin && (
            <button
              type="button"
              onClick={onNavigateAdmin}
              className={`ml-0.5 flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors sm:text-sm ${
                isAdminRoute
                  ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                  : 'bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200'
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
