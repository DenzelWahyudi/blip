import type { TaxonomyConfig } from '../types/library';
import { diffTagSets, type ChangeSummaryItem } from './referenceDiff';

export interface TaxonomyBucketDiff {
  added: string[];
  removed: string[];
  reordered: boolean;
}

const TAXONOMY_BUCKETS: ReadonlyArray<{
  key: keyof TaxonomyConfig;
  label: string;
}> = [
  { key: 'categories', label: 'Categories' },
  { key: 'screenTypes', label: 'Screen Types' },
  { key: 'uiElements', label: 'UI Elements' },
  { key: 'flows', label: 'Flows' },
];

/**
 * Computes added, removed, and relative-order changes for a single taxonomy tag list.
 */
export function diffTaxonomyBucket(
  prevTags: string[],
  nextTags: string[],
): TaxonomyBucketDiff {
  const { added, removed } = diffTagSets(prevTags, nextTags);
  const prevSet = new Set(prevTags);
  const nextSet = new Set(nextTags);

  const prevCommonOrder = prevTags.filter((tag) => nextSet.has(tag));
  const nextCommonOrder = nextTags.filter((tag) => prevSet.has(tag));
  const reordered = prevCommonOrder.some((tag, idx) => tag !== nextCommonOrder[idx]);

  return { added, removed, reordered };
}

/**
 * Computes itemized differences between the saved TaxonomyConfig and the admin's current draft.
 */
export function diffTaxonomyConfigs(
  original: TaxonomyConfig,
  draft: TaxonomyConfig,
): ChangeSummaryItem[] {
  const changes: ChangeSummaryItem[] = [];

  for (const { key, label } of TAXONOMY_BUCKETS) {
    const prevTags = original[key];
    const nextTags = draft[key];
    const { added, removed, reordered } = diffTaxonomyBucket(prevTags, nextTags);

    for (const tag of added) {
      changes.push({
        id: `tax-add-${key}-${tag}`,
        kind: 'added',
        label,
        detail: `"${tag}"`,
      });
    }

    for (const tag of removed) {
      changes.push({
        id: `tax-del-${key}-${tag}`,
        kind: 'removed',
        label,
        detail: `"${tag}"`,
      });
    }

    if (reordered) {
      changes.push({
        id: `tax-reorder-${key}`,
        kind: 'reordered',
        label: `${label} Order`,
        detail: nextTags.map((tag, idx) => `${idx + 1}. ${tag}`).join(' · '),
      });
    }
  }

  return changes;
}
