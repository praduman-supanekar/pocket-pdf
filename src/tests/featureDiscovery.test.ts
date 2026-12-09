import assert from 'node:assert/strict';
import test from 'node:test';
import {
  damerauLevenshtein,
  getDistinctFormats,
  queryFeatures,
} from '../core/featureDiscovery';
import {
  FEATURE_CATEGORIES,
  FEATURE_CATEGORY_MAP,
  FEATURE_REGISTRY,
  getCategoryCounts,
  isFeatureRunnable,
} from '../core/featureRegistry';
import {
  createCollectionState,
  createInitialPersonalizationState,
  deleteCollectionState,
  recordFeatureUsageState,
  sanitizePersonalizationState,
  toggleFavoriteState,
  toggleFeatureInCollectionState,
  togglePinnedState,
} from '../core/personalization';
import { TOOLS } from '../components/toolRegistry';

test('D1. Feature Registry covers all 52 Studio tools + 35 domain categories with unique IDs', () => {
  assert.ok(FEATURE_CATEGORIES.length >= 35, 'Expected at least 35 domain categories');

  const ids = new Set<string>();
  for (const feat of FEATURE_REGISTRY) {
    assert.equal(ids.has(feat.id), false, `Duplicate feature id: ${feat.id}`);
    ids.add(feat.id);
    assert.ok(
      FEATURE_CATEGORY_MAP.has(feat.categoryId),
      `Unknown categoryId "${feat.categoryId}" on ${feat.id}`
    );
  }

  // Every active Studio tool must be registered and marked runnable
  for (const tool of TOOLS) {
    const entry = FEATURE_REGISTRY.find(
      (f) => f.launchTarget.kind === 'tool' && f.launchTarget.toolId === tool.id
    );
    assert.ok(entry, `Missing Studio tool in Feature Registry: ${tool.id}`);
    assert.equal(
      isFeatureRunnable(entry),
      true,
      `Studio tool ${tool.id} should have runnable status`
    );
  }

  // Planned / COMING_SOON items must strictly NEVER be runnable
  const planned = FEATURE_REGISTRY.filter((f) => f.status === 'COMING_SOON');
  assert.ok(planned.length >= 3, 'Expected transparent COMING_SOON roadmap items');
  for (const item of planned) {
    assert.equal(isFeatureRunnable(item), false);
    assert.equal(item.launchTarget.kind, 'planned');
  }

  const counts = getCategoryCounts();
  const totalCounted = Object.values(counts).reduce((sum, n) => sum + n, 0);
  assert.equal(totalCounted, FEATURE_REGISTRY.length);
});

test('D2. Smart Intent Search resolves everyday goals without cloud AI', () => {
  const smaller = queryFeatures(FEATURE_REGISTRY, { query: 'make pdf smaller' }).slice(0, 5);
  assert.ok(
    smaller.some((r) => r.item.id === 'targetCompress' || r.item.id === 'optimize'),
    'Expected compression tools for "make pdf smaller"'
  );

  const privacy = queryFeatures(FEATURE_REGISTRY, { query: 'remove personal information' }).slice(0, 5);
  assert.ok(
    privacy.some((r) => r.item.id === 'piiRedactor' && r.item.status === 'AVAILABLE') &&
      privacy.some((r) => r.item.id === 'scrubMetadata'),
    'Expected PII Redactor and Metadata Scrubber for personal info removal'
  );

  const combine = queryFeatures(FEATURE_REGISTRY, { query: 'combine files' }).slice(0, 4);
  assert.equal(combine[0].item.id, 'merge', 'Expected Merge PDFs top-ranked for "combine files"');

  const photo = queryFeatures(FEATURE_REGISTRY, { query: 'photo to document' }).slice(0, 4);
  assert.ok(
    photo.some((r) => r.item.id === 'imagesToPdf' || r.item.id === 'cameraDocScanner'),
    'Expected Images -> PDF or Camera Scan for "photo to document"'
  );

  const tables = queryFeatures(FEATURE_REGISTRY, { query: 'extract tables' }).slice(0, 3);
  assert.equal(tables[0].item.id, 'tableExtractor');

  const compare = queryFeatures(FEATURE_REGISTRY, { query: 'compare two documents' }).slice(0, 4);
  assert.ok(
    compare.some((r) => r.item.id === 'pdfTextDiff') &&
      compare.some((r) => r.item.id === 'visualDiff')
  );
});

test('D3. Typo-tolerant Damerau-Levenshtein matching handles misspellings gracefully', () => {
  assert.equal(damerauLevenshtein('compress', 'compres'), 1);
  assert.equal(damerauLevenshtein('watermark', 'watremrak'), 2);

  const compResults = queryFeatures(FEATURE_REGISTRY, { query: 'compres' });
  assert.ok(
    compResults.some((r) => r.item.id === 'targetCompress'),
    'Expected typo query "compres" to discover Target Size Compressor'
  );

  const wmResults = queryFeatures(FEATURE_REGISTRY, { query: 'watrmark' });
  assert.ok(
    wmResults.some((r) => r.item.id === 'watermark'),
    'Expected typo query "watrmark" to discover Watermark'
  );
});

test('D4. Multi-facet filters (status, category, formats, favorites, recent) and sorting work cleanly', () => {
  const comingSoon = queryFeatures(FEATURE_REGISTRY, { statusFilter: 'coming_soon' });
  assert.ok(comingSoon.length >= 3);
  assert.ok(comingSoon.every((r) => r.item.status === 'COMING_SOON'));

  const experimental = queryFeatures(FEATURE_REGISTRY, { statusFilter: 'experimental' });
  assert.ok(experimental.length >= 2);
  assert.ok(experimental.every((r) => r.item.status === 'EXPERIMENTAL'));

  const favs = new Set(['batesNumbering', 'posterTiler']);
  const favResults = queryFeatures(FEATURE_REGISTRY, {
    statusFilter: 'favorites',
    favoriteIds: favs,
    sortBy: 'alphabetical',
  });
  assert.equal(favResults.length, 2);
  assert.ok(favResults[0].item.name.localeCompare(favResults[1].item.name) <= 0);

  const csvOutputs = queryFeatures(FEATURE_REGISTRY, { outputFormat: 'CSV' });
  assert.ok(csvOutputs.some((r) => r.item.id === 'tableExtractor'));

  const recents = ['posterTiler', 'merge'];
  const recentSorted = queryFeatures(FEATURE_REGISTRY, {
    statusFilter: 'recent',
    recentIds: recents,
    sortBy: 'recently-used',
  });
  assert.deepEqual(
    recentSorted.map((r) => r.item.id),
    ['posterTiler', 'merge']
  );

  const formats = getDistinctFormats(FEATURE_REGISTRY);
  assert.ok(formats.inputs.includes('PDF'));
  assert.ok(formats.outputs.includes('ZIP'));
});

test('D5. Personalization pure state manages favorites, pins, recents, usage history, collections, and sanitization', () => {
  let state = createInitialPersonalizationState();
  state = toggleFavoriteState(state, 'posterTiler');
  assert.ok(state.favorites.includes('posterTiler'));
  state = toggleFavoriteState(state, 'posterTiler');
  assert.equal(state.favorites.includes('posterTiler'), false);

  state = togglePinnedState(state, 'qrVerifyStamp');
  assert.ok(state.pinned.includes('qrVerifyStamp'));

  state = recordFeatureUsageState(state, 'merge', 'Merge PDFs', 1000);
  state = recordFeatureUsageState(state, 'posterTiler', 'Poster Tiling', 2000);
  state = recordFeatureUsageState(state, 'merge', 'Merge PDFs', 3000);

  assert.deepEqual(state.recentIds.slice(0, 2), ['merge', 'posterTiler']);
  assert.equal(state.usageCounts.merge, 2);
  assert.equal(state.usageCounts.posterTiler, 1);
  assert.equal(state.lastTask?.featureId, 'merge');
  assert.equal(state.history.length, 3);

  state = createCollectionState(state, 'Tax Filing Kit', 4000);
  const created = state.collections.find((c) => c.name === 'Tax Filing Kit');
  assert.ok(created);

  state = toggleFeatureInCollectionState(state, created.id, 'tableExtractor');
  assert.ok(
    state.collections.find((c) => c.id === created.id)?.featureIds.includes('tableExtractor')
  );

  state = deleteCollectionState(state, created.id);
  assert.equal(state.collections.some((c) => c.id === created.id), false);

  // Resilient sanitization against malformed stored JSON
  const cleaned = sanitizePersonalizationState({ favorites: ['merge', 123], usageCounts: { merge: -5 } });
  assert.deepEqual(cleaned.favorites, ['merge']);
  assert.deepEqual(cleaned.usageCounts, {});
});
