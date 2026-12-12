import { useState } from 'react';
import { ArrowUpDown, ChevronDown, ChevronUp, Pencil, Plus, Trash2 } from 'lucide-react';
import type { ChangeKind, ChangeSummaryItem } from './referenceDiff';

const KIND_STYLES: Record<
  ChangeKind,
  {
    badgeLabel: string;
    badgeClass: string;
    Icon: typeof Plus;
  }
> = {
  added: {
    badgeLabel: 'Added',
    badgeClass:
      'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    Icon: Plus,
  },
  removed: {
    badgeLabel: 'Removed',
    badgeClass: 'border-red-500/30 bg-red-500/15 text-red-700 dark:text-red-300',
    Icon: Trash2,
  },
  modified: {
    badgeLabel: 'Modified',
    badgeClass:
      'border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-300',
    Icon: Pencil,
  },
  reordered: {
    badgeLabel: 'Reordered',
    badgeClass: 'border-blue-500/30 bg-blue-500/15 text-blue-700 dark:text-blue-300',
    Icon: ArrowUpDown,
  },
};

interface ChangesPanelProps {
  changes: ChangeSummaryItem[];
  compact?: boolean;
}

/**
 * Displays an itemized summary of edits made to an admin entity before saving.
 */
export function ChangesPanel({ changes, compact = false }: ChangesPanelProps) {
  const [expanded, setExpanded] = useState(!compact);

  if (changes.length === 0) return null;

  const countLabel = `${changes.length} ${changes.length === 1 ? 'change' : 'changes'}`;
  const collapsedSummary = Array.from(new Set(changes.map((c) => c.label))).join(', ');

  return (
    <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 dark:border-amber-400/25 dark:bg-amber-500/10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
            {countLabel}
          </span>
          <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
            {compact ? 'Pending changes before saving' : 'Modified since last save'}
          </span>
          {!expanded && (
            <span className="truncate text-xs text-neutral-600 dark:text-neutral-300">
              {collapsedSummary}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-neutral-700 hover:bg-amber-500/15 dark:text-neutral-200"
        >
          {expanded ? (
            <>
              Hide details
              <ChevronUp className="h-3.5 w-3.5" />
            </>
          ) : (
            <>
              Show details
              <ChevronDown className="h-3.5 w-3.5" />
            </>
          )}
        </button>
      </div>

      {expanded && (
        <ul className="mt-2.5 max-h-56 space-y-1.5 overflow-y-auto border-t border-amber-500/20 pt-2.5">
          {changes.map((change) => {
            const meta = KIND_STYLES[change.kind];
            const KindIcon = meta.Icon;
            return (
              <li
                key={change.id}
                className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs leading-relaxed"
              >
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                >
                  <KindIcon className="h-2.5 w-2.5" />
                  {meta.badgeLabel}
                </span>
                <span className="font-semibold text-neutral-900 dark:text-white">
                  {change.label}:
                </span>
                <span className="break-words text-neutral-600 dark:text-neutral-300">
                  {change.detail}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
