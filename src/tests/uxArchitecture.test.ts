import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FEATURE_CATEGORIES,
  getFeatureById,
  isFeatureRunnable,
} from '../core/featureRegistry';
import {
  clearSearchHistoryState,
  createInitialPersonalizationState,
  deletePipelineTemplateState,
  recordSearchQueryState,
  sanitizePersonalizationState,
  savePipelineTemplateState,
  updateUiPreferencesState,
} from '../core/personalization';
import {
  DOMAIN_SUPER_GROUPS,
  filterSessionReceipts,
  getDomainGroupForCategory,
  getReceiptOperationOptions,
  getRelatedFeatures,
  POPULAR_USER_TASKS,
  serializeReceiptAuditJson,
  validatePipelinePlan,
} from '../core/uxArchitecture';
import type { SessionReceiptEntry } from '../types/session';

test('UX-01: DOMAIN_SUPER_GROUPS covers all 35 FEATURE_CATEGORIES with zero duplicates or gaps', () => {
  const seen = new Set<string>();
  for (const group of DOMAIN_SUPER_GROUPS) {
    assert.ok(group.categoryIds.length > 0, `Group ${group.id} must have categories`);
    for (const catId of group.categoryIds) {
      assert.equal(seen.has(catId), false, `Duplicate category ${catId} in super-groups`);
      seen.add(catId);
      const lookedUp = getDomainGroupForCategory(catId);
      assert.equal(lookedUp?.id, group.id);
    }
  }
  assert.equal(seen.size, FEATURE_CATEGORIES.length);
  for (const cat of FEATURE_CATEGORIES) {
    assert.equal(seen.has(cat.id), true, `Missing category ${cat.id} in DOMAIN_SUPER_GROUPS`);
  }
});

test('UX-02: POPULAR_USER_TASKS map strictly to real, runnable features in FEATURE_REGISTRY', () => {
  assert.ok(POPULAR_USER_TASKS.length >= 10);
  for (const task of POPULAR_USER_TASKS) {
    const feat = getFeatureById(task.featureId);
    assert.ok(feat, `Popular task "${task.intentTitle}" references unknown ID ${task.featureId}`);
    assert.equal(
      isFeatureRunnable(feat),
      true,
      `Popular task "${task.intentTitle}" must reference a runnable feature`
    );
  }
});

test('UX-03: getRelatedFeatures returns relevant runnable tools without self-duplicates', () => {
  const related = getRelatedFeatures('merge', 4);
  assert.equal(related.length, 4);
  assert.equal(
    related.some((r) => r.id === 'merge'),
    false
  );
  for (const item of related) {
    assert.equal(isFeatureRunnable(item), true);
  }
});

test('UX-04: filterSessionReceipts & serializeReceiptAuditJson search, filter, and serialize honestly', () => {
  const now = Date.parse('2026-06-01T12:00:00.000Z');
  const sampleReceipts: SessionReceiptEntry[] = [
    {
      id: 'r1',
      filename: 'contract-merged.pdf',
      bytes: new Uint8Array([1, 2, 3]),
      receipt: {
        operation: 'Merge PDFs',
        inputSha256: 'aaaa1111bbbb2222',
        outputSha256: 'cccc3333dddd4444',
        inputBytes: 12000,
        outputBytes: 11800,
        sizeDeltaBytes: -200,
        sizeDeltaPercent: -1.67,
        durationMs: 14.2,
        inputPageCount: 4,
        outputPageCount: 4,
        executedAt: '2026-06-01T11:45:00.000Z',
        networkCalls: 0,
        executionMode: '100% Local (Zero-Upload)',
      },
    },
    {
      id: 'r2',
      filename: 'invoice-compressed.pdf',
      bytes: new Uint8Array([4, 5, 6]),
      receipt: {
        operation: 'Target Size Compressor',
        inputSha256: 'eeee5555ffff6666',
        outputSha256: '7777888899990000',
        inputBytes: 400000,
        outputBytes: 180000,
        sizeDeltaBytes: -220000,
        sizeDeltaPercent: -55,
        durationMs: 92.5,
        inputPageCount: 2,
        outputPageCount: 2,
        executedAt: '2026-06-01T08:00:00.000Z',
        networkCalls: 0,
        executionMode: '100% Local (Zero-Upload)',
      },
    },
  ];

  const ops = getReceiptOperationOptions(sampleReceipts);
  assert.deepEqual(ops, ['Merge PDFs', 'Target Size Compressor']);

  assert.equal(
    filterSessionReceipts(sampleReceipts, { query: '77778888' }).length,
    1
  );
  assert.equal(
    filterSessionReceipts(sampleReceipts, { operation: 'Merge PDFs' }).length,
    1
  );
  assert.equal(
    filterSessionReceipts(sampleReceipts, { dateFilter: 'last-hour', nowMs: now }).length,
    1
  );
  assert.equal(
    filterSessionReceipts(sampleReceipts, { dateFilter: 'today', nowMs: now }).length,
    2
  );

  const exported = JSON.parse(serializeReceiptAuditJson(sampleReceipts[0]));
  assert.equal(exported.schema, 'pocketpdf-integrity-receipt/v1');
  assert.equal(exported.integrityDigests.algorithm, 'SHA-256');
  assert.equal(exported.integrityDigests.outputSha256, 'cccc3333dddd4444');
  assert.match(exported.integrityDigests.scopeNote, /integrity/i);
});

test('UX-05: validatePipelinePlan catches missing files/steps and invalid parameters', () => {
  const emptyCheck = validatePipelinePlan([], 0);
  assert.equal(emptyCheck.valid, false);
  assert.ok(emptyCheck.issues.length >= 2);

  const badWatermark = validatePipelinePlan(
    [{ id: 'w1', type: 'watermark', options: { text: '   ', opacity: 0.2, fontSize: 40, angle: 45 } }],
    1
  );
  assert.equal(badWatermark.valid, false);

  const validPlan = validatePipelinePlan(
    [
      { id: 'm1', type: 'merge' },
      { id: 'o1', type: 'optimize' },
    ],
    2
  );
  assert.equal(validPlan.valid, true);
  assert.equal(validPlan.issues.length, 0);
});

test('UX-06: Personalization supports recent searches, saved pipelines, preferences & legacy state', () => {
  let state = createInitialPersonalizationState();
  state = recordSearchQueryState(state, 'make pdf smaller');
  state = recordSearchQueryState(state, 'remove metadata');
  state = recordSearchQueryState(state, 'MAKE PDF SMALLER');
  assert.deepEqual(state.recentSearches, ['MAKE PDF SMALLER', 'remove metadata']);

  state = clearSearchHistoryState(state);
  assert.deepEqual(state.recentSearches, []);

  state = savePipelineTemplateState(state, 'Legal Clean Pack', [{ id: 's1', type: 'deepScrub' }]);
  assert.equal(state.savedPipelines.length, 1);
  assert.equal(state.savedPipelines[0].name, 'Legal Clean Pack');

  state = deletePipelineTemplateState(state, state.savedPipelines[0].id);
  assert.equal(state.savedPipelines.length, 0);

  state = updateUiPreferencesState(state, { reducedMotion: true, compactDensity: true });
  assert.equal(state.preferences.reducedMotion, true);
  assert.equal(state.preferences.compactDensity, true);

  // Legacy localStorage payload missing new fields sanitizes cleanly
  const legacySanitized = sanitizePersonalizationState({ version: 1, favorites: ['merge'] });
  assert.deepEqual(legacySanitized.recentSearches, []);
  assert.deepEqual(legacySanitized.savedPipelines, []);
  assert.equal(legacySanitized.preferences.reducedMotion, false);
});
