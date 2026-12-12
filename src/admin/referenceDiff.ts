import type { DesignReference, FlowGroup, ScreenItem } from '../types/library';

export type ChangeKind = 'added' | 'removed' | 'modified' | 'reordered';

export interface ChangeSummaryItem {
  id: string;
  kind: ChangeKind;
  label: string;
  detail: string;
}

export type ReferenceChangeKind = ChangeKind;
export type ReferenceChangeSection = 'Metadata' | 'Screens' | 'Flow Sequences';

export interface ReferenceChangeItem extends ChangeSummaryItem {
  section: ReferenceChangeSection;
}

function truncateText(value: string, maxLength = 56): string {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength - 1)}…`;
}

function formatTextTransition(prev: string, next: string): string {
  if (!prev && next) return `Added "${truncateText(next)}"`;
  if (prev && !next) return `Cleared (was "${truncateText(prev)}")`;
  return `"${truncateText(prev)}" → "${truncateText(next)}"`;
}

export function diffTagSets(prevTags: string[], nextTags: string[]): {
  added: string[];
  removed: string[];
} {
  const prevUnique = Array.from(new Set(prevTags));
  const nextUnique = Array.from(new Set(nextTags));
  const prevSet = new Set(prevUnique);
  const nextSet = new Set(nextUnique);

  return {
    added: nextUnique.filter((tag) => !prevSet.has(tag)),
    removed: prevUnique.filter((tag) => !nextSet.has(tag)),
  };
}

function formatTagDiff(added: string[], removed: string[]): string {
  const parts: string[] = [];
  if (added.length > 0) parts.push(`Added: ${added.join(', ')}`);
  if (removed.length > 0) parts.push(`Removed: ${removed.join(', ')}`);
  return parts.join(' · ');
}

function resolveScreenTitle(screenId: string | undefined, screens: ScreenItem[]): string {
  if (!screenId) return 'None';
  const match = screens.find((s) => s.id === screenId);
  return match?.title.trim() || screenId;
}

function diffReferenceMetadata(
  original: DesignReference,
  draft: DesignReference,
  combinedScreens: ScreenItem[],
): ReferenceChangeItem[] {
  const changes: ReferenceChangeItem[] = [];

  const textFields: Array<{
    key: 'name' | 'slug' | 'tagline' | 'url';
    label: string;
  }> = [
    { key: 'name', label: 'Name' },
    { key: 'slug', label: 'URL Slug' },
    { key: 'tagline', label: 'Tagline' },
    { key: 'url', label: 'Website URL' },
  ];

  for (const field of textFields) {
    const prev = original[field.key];
    const next = draft[field.key];
    if (prev !== next) {
      changes.push({
        id: `meta-${field.key}`,
        section: 'Metadata',
        kind: 'modified',
        label: field.label,
        detail: formatTextTransition(prev, next),
      });
    }
  }

  if (Boolean(original.featured) !== Boolean(draft.featured)) {
    changes.push({
      id: 'meta-featured',
      section: 'Metadata',
      kind: 'modified',
      label: 'Featured',
      detail: `${original.featured ? 'Yes' : 'No'} → ${draft.featured ? 'Yes' : 'No'}`,
    });
  }

  if (original.platform !== draft.platform) {
    changes.push({
      id: 'meta-platform',
      section: 'Metadata',
      kind: 'modified',
      label: 'Platform',
      detail: `${original.platform} → ${draft.platform}`,
    });
  }

  if (original.iconUrl !== draft.iconUrl) {
    const kind: ReferenceChangeKind = !original.iconUrl
      ? 'added'
      : !draft.iconUrl
        ? 'removed'
        : 'modified';
    const detail =
      kind === 'added'
        ? 'Added app icon'
        : kind === 'removed'
          ? 'Removed app icon'
          : 'Replaced app icon';
    changes.push({
      id: 'meta-icon',
      section: 'Metadata',
      kind,
      label: 'App Icon',
      detail,
    });
  }

  const categoryDiff = diffTagSets(original.categories, draft.categories);
  if (categoryDiff.added.length > 0 || categoryDiff.removed.length > 0) {
    changes.push({
      id: 'meta-categories',
      section: 'Metadata',
      kind: 'modified',
      label: 'Categories',
      detail: formatTagDiff(categoryDiff.added, categoryDiff.removed),
    });
  }

  const prevCover = original.featuredScreenId ?? '';
  const nextCover = draft.featuredScreenId ?? '';
  if (prevCover !== nextCover) {
    const prevTitle = resolveScreenTitle(original.featuredScreenId, combinedScreens);
    const nextTitle = resolveScreenTitle(draft.featuredScreenId, combinedScreens);
    changes.push({
      id: 'meta-cover',
      section: 'Metadata',
      kind: 'modified',
      label: 'Card Cover',
      detail: !prevCover
        ? `Set to "${nextTitle}"`
        : !nextCover
          ? `Cleared (was "${prevTitle}")`
          : `"${prevTitle}" → "${nextTitle}"`,
    });
  }

  return changes;
}

function diffScreens(
  originalScreens: ScreenItem[],
  draftScreens: ScreenItem[],
): ReferenceChangeItem[] {
  const changes: ReferenceChangeItem[] = [];
  const origById = new Map(originalScreens.map((s) => [s.id, s]));
  const draftById = new Map(draftScreens.map((s) => [s.id, s]));

  for (const screen of draftScreens) {
    if (!origById.has(screen.id)) {
      const title = screen.title.trim() || 'Untitled Screen';
      changes.push({
        id: `screen-add-${screen.id}`,
        section: 'Screens',
        kind: 'added',
        label: `Screen "${title}"`,
        detail: `Added (${screen.viewport ?? 'desktop'})`,
      });
    }
  }

  for (const screen of originalScreens) {
    if (!draftById.has(screen.id)) {
      const title = screen.title.trim() || 'Untitled Screen';
      changes.push({
        id: `screen-del-${screen.id}`,
        section: 'Screens',
        kind: 'removed',
        label: `Screen "${title}"`,
        detail: 'Removed screen',
      });
    }
  }

  for (const curr of draftScreens) {
    const prev = origById.get(curr.id);
    if (!prev) continue;

    const details: string[] = [];
    if (prev.title !== curr.title) {
      details.push(`Title: ${formatTextTransition(prev.title, curr.title)}`);
    }
    if (Boolean(prev.highlighted) !== Boolean(curr.highlighted)) {
      details.push(`Highlight: ${prev.highlighted ? 'On' : 'Off'} → ${curr.highlighted ? 'On' : 'Off'}`);
    }

    const screenTypeDiff = diffTagSets(prev.screenTypes, curr.screenTypes);
    if (screenTypeDiff.added.length > 0 || screenTypeDiff.removed.length > 0) {
      details.push(`Screen Types (${formatTagDiff(screenTypeDiff.added, screenTypeDiff.removed)})`);
    }

    const uiElementDiff = diffTagSets(prev.uiElements, curr.uiElements);
    if (uiElementDiff.added.length > 0 || uiElementDiff.removed.length > 0) {
      details.push(`UI Elements (${formatTagDiff(uiElementDiff.added, uiElementDiff.removed)})`);
    }

    const prevFlow = prev.flow ?? '';
    const currFlow = curr.flow ?? '';
    if (prevFlow !== currFlow) {
      details.push(`Flow Category: ${formatTextTransition(prevFlow, currFlow)}`);
    }

    const prevNotes = prev.notes ?? '';
    const currNotes = curr.notes ?? '';
    if (prevNotes !== currNotes) {
      details.push(`Notes: ${formatTextTransition(prevNotes, currNotes)}`);
    }

    if (details.length > 0) {
      const displayTitle = curr.title.trim() || prev.title.trim() || 'Untitled Screen';
      changes.push({
        id: `screen-mod-${curr.id}`,
        section: 'Screens',
        kind: 'modified',
        label: `Screen "${displayTitle}"`,
        detail: details.join(' · '),
      });
    }
  }

  const origCommonOrder = originalScreens
    .filter((s) => draftById.has(s.id))
    .map((s) => s.id);
  const draftCommonOrder = draftScreens
    .filter((s) => origById.has(s.id))
    .map((s) => s.id);

  if (origCommonOrder.some((id, idx) => id !== draftCommonOrder[idx])) {
    const orderedLabels = draftScreens.map(
      (s, idx) => `${idx + 1}. ${s.title.trim() || 'Untitled'}`,
    );
    changes.push({
      id: 'screens-reorder',
      section: 'Screens',
      kind: 'reordered',
      label: 'Screen Order',
      detail: orderedLabels.join(' · '),
    });
  }

  return changes;
}

function diffFlowGroups(
  originalGroups: FlowGroup[],
  draftGroups: FlowGroup[],
  combinedScreens: ScreenItem[],
): ReferenceChangeItem[] {
  const changes: ReferenceChangeItem[] = [];
  const origById = new Map(originalGroups.map((g) => [g.id, g]));
  const draftById = new Map(draftGroups.map((g) => [g.id, g]));

  for (const group of draftGroups) {
    if (!origById.has(group.id)) {
      const name = group.name.trim() || 'Untitled Flow';
      const stepCount = group.screenIds.length;
      changes.push({
        id: `flow-add-${group.id}`,
        section: 'Flow Sequences',
        kind: 'added',
        label: `Flow "${name}"`,
        detail: `Added (${stepCount} ${stepCount === 1 ? 'step' : 'steps'})`,
      });
    }
  }

  for (const group of originalGroups) {
    if (!draftById.has(group.id)) {
      const name = group.name.trim() || 'Untitled Flow';
      changes.push({
        id: `flow-del-${group.id}`,
        section: 'Flow Sequences',
        kind: 'removed',
        label: `Flow "${name}"`,
        detail: 'Removed flow sequence',
      });
    }
  }

  for (const curr of draftGroups) {
    const prev = origById.get(curr.id);
    if (!prev) continue;

    const details: string[] = [];
    if (prev.name !== curr.name) {
      details.push(`Title: ${formatTextTransition(prev.name, curr.name)}`);
    }

    const prevCategory = prev.flowCategory ?? '';
    const currCategory = curr.flowCategory ?? '';
    if (prevCategory !== currCategory) {
      details.push(`Category: ${formatTextTransition(prevCategory, currCategory)}`);
    }

    const prevDesc = prev.description ?? '';
    const currDesc = curr.description ?? '';
    if (prevDesc !== currDesc) {
      details.push(`Description: ${formatTextTransition(prevDesc, currDesc)}`);
    }

    const stepsChanged =
      prev.screenIds.length !== curr.screenIds.length ||
      prev.screenIds.some((id, idx) => id !== curr.screenIds[idx]);
    if (stepsChanged) {
      if (curr.screenIds.length === 0) {
        details.push(`Steps: Cleared all ${prev.screenIds.length} steps`);
      } else {
        const stepTitles = curr.screenIds.map(
          (id, idx) => `${idx + 1}. ${resolveScreenTitle(id, combinedScreens)}`,
        );
        details.push(
          `Steps (${prev.screenIds.length} → ${curr.screenIds.length}): ${stepTitles.join(' → ')}`,
        );
      }
    }

    if (details.length > 0) {
      const displayName = curr.name.trim() || prev.name.trim() || 'Untitled Flow';
      changes.push({
        id: `flow-mod-${curr.id}`,
        section: 'Flow Sequences',
        kind: 'modified',
        label: `Flow "${displayName}"`,
        detail: details.join(' · '),
      });
    }
  }

  return changes;
}

/**
 * Computes itemized differences between the saved reference and the admin's current draft,
 * ignoring derived screen.platform values and server-managed timestamps.
 */
export function diffDesignReferences(
  original: DesignReference,
  draft: DesignReference,
): ReferenceChangeItem[] {
  const combinedScreens = [...draft.screens, ...original.screens];
  return [
    ...diffReferenceMetadata(original, draft, combinedScreens),
    ...diffScreens(original.screens, draft.screens),
    ...diffFlowGroups(original.flowGroups, draft.flowGroups, combinedScreens),
  ];
}

/**
 * Returns true once the admin has populated or altered any field on a new reference draft.
 */
export function hasNewReferenceChanges(draft: DesignReference): boolean {
  return Boolean(
    draft.name ||
      draft.slug ||
      draft.tagline ||
      draft.url ||
      draft.platform !== 'Web' ||
      draft.categories.length > 0 ||
      draft.iconUrl ||
      draft.featuredScreenId ||
      draft.featured ||
      draft.screens.length > 0 ||
      draft.flowGroups.length > 0,
  );
}
