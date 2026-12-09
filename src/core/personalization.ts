import type { PipelineStep } from './pipeline';

export interface UsageHistoryEntry {
  featureId: string;
  timestamp: number;
  label: string;
}

export interface CustomCollection {
  id: string;
  name: string;
  featureIds: string[];
  createdAt: number;
}

export interface LastTaskState {
  featureId: string;
  label: string;
  timestamp: number;
}

export interface SavedPipelineTemplate {
  id: string;
  name: string;
  steps: PipelineStep[];
  createdAt: number;
}

export interface UiPreferences {
  reducedMotion: boolean;
  compactDensity: boolean;
}

export interface PersonalizationState {
  version: number;
  favorites: string[];
  pinned: string[];
  recentIds: string[];
  recentSearches: string[];
  usageCounts: Record<string, number>;
  history: UsageHistoryEntry[];
  collections: CustomCollection[];
  savedPipelines: SavedPipelineTemplate[];
  preferences: UiPreferences;
  lastTask: LastTaskState | null;
}

export const PERSONALIZATION_STORAGE_KEY = 'pocketpdf.personalization.v1';

export const DEFAULT_UI_PREFERENCES: UiPreferences = {
  reducedMotion: false,
  compactDensity: false,
};

export const DEFAULT_PERSONALIZATION_STATE: PersonalizationState = {
  version: 1,
  favorites: ['merge', 'targetCompress', 'piiRedactor', 'pdfSecurity'],
  pinned: ['merge', 'targetCompress', 'visualSign'],
  recentIds: [],
  recentSearches: [],
  usageCounts: {},
  history: [],
  collections: [
    {
      id: 'col-portal-pack',
      name: 'Portal Upload Kit',
      featureIds: ['targetCompress', 'splitBySize', 'preflightAuditor', 'scrubMetadata'],
      createdAt: 1700000000000,
    },
    {
      id: 'col-legal-redact',
      name: 'Legal & Privacy Kit',
      featureIds: ['piiRedactor', 'batesNumbering', 'threatSanitizer', 'qrVerifyStamp'],
      createdAt: 1700000001000,
    },
  ],
  savedPipelines: [],
  preferences: { ...DEFAULT_UI_PREFERENCES },
  lastTask: null,
};

export function createInitialPersonalizationState(): PersonalizationState {
  return {
    ...DEFAULT_PERSONALIZATION_STATE,
    favorites: [...DEFAULT_PERSONALIZATION_STATE.favorites],
    pinned: [...DEFAULT_PERSONALIZATION_STATE.pinned],
    recentIds: [],
    recentSearches: [],
    usageCounts: {},
    history: [],
    collections: DEFAULT_PERSONALIZATION_STATE.collections.map((c) => ({
      ...c,
      featureIds: [...c.featureIds],
    })),
    savedPipelines: [],
    preferences: { ...DEFAULT_UI_PREFERENCES },
    lastTask: null,
  };
}

export function sanitizePersonalizationState(raw: unknown): PersonalizationState {
  const base = createInitialPersonalizationState();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<PersonalizationState>;

  const strArray = (val: unknown, fallback: string[], limit = 60): string[] =>
    Array.isArray(val)
      ? Array.from(
          new Set(
            val
              .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
              .map((x) => x.trim())
          )
        ).slice(0, limit)
      : fallback;

  const usageCounts: Record<string, number> = {};
  if (obj.usageCounts && typeof obj.usageCounts === 'object') {
    for (const [k, v] of Object.entries(obj.usageCounts)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        usageCounts[k] = Math.floor(v);
      }
    }
  }

  const history: UsageHistoryEntry[] = Array.isArray(obj.history)
    ? obj.history
        .filter(
          (h): h is UsageHistoryEntry =>
            Boolean(h) &&
            typeof h.featureId === 'string' &&
            typeof h.timestamp === 'number' &&
            typeof h.label === 'string'
        )
        .slice(0, 40)
    : [];

  const collections: CustomCollection[] = Array.isArray(obj.collections)
    ? obj.collections
        .filter(
          (c): c is CustomCollection =>
            Boolean(c) &&
            typeof c.id === 'string' &&
            typeof c.name === 'string' &&
            Array.isArray(c.featureIds)
        )
        .map((c) => ({
          id: c.id,
          name: c.name.trim().slice(0, 48) || 'Collection',
          featureIds: strArray(c.featureIds, [], 40),
          createdAt: typeof c.createdAt === 'number' ? c.createdAt : Date.now(),
        }))
        .slice(0, 20)
    : base.collections;

  const savedPipelines: SavedPipelineTemplate[] = Array.isArray(obj.savedPipelines)
    ? obj.savedPipelines
        .filter(
          (p): p is SavedPipelineTemplate =>
            Boolean(p) &&
            typeof p.id === 'string' &&
            typeof p.name === 'string' &&
            Array.isArray(p.steps) &&
            p.steps.length > 0
        )
        .map((p) => ({
          id: p.id,
          name: p.name.trim().slice(0, 56) || 'Saved Workflow',
          steps: p.steps.slice(0, 24),
          createdAt: typeof p.createdAt === 'number' ? p.createdAt : Date.now(),
        }))
        .slice(0, 16)
    : [];

  const preferences: UiPreferences = {
    reducedMotion: Boolean(obj.preferences?.reducedMotion),
    compactDensity: Boolean(obj.preferences?.compactDensity),
  };

  const lastTask =
    obj.lastTask &&
    typeof obj.lastTask.featureId === 'string' &&
    typeof obj.lastTask.label === 'string' &&
    typeof obj.lastTask.timestamp === 'number'
      ? obj.lastTask
      : null;

  return {
    version: 1,
    favorites: strArray(obj.favorites, base.favorites, 80),
    pinned: strArray(obj.pinned, base.pinned, 12),
    recentIds: strArray(obj.recentIds, [], 25),
    recentSearches: strArray(obj.recentSearches, [], 8),
    usageCounts,
    history,
    collections,
    savedPipelines,
    preferences,
    lastTask,
  };
}

export function toggleFavoriteState(state: PersonalizationState, featureId: string): PersonalizationState {
  const exists = state.favorites.includes(featureId);
  return {
    ...state,
    favorites: exists
      ? state.favorites.filter((id) => id !== featureId)
      : [featureId, ...state.favorites].slice(0, 80),
  };
}

export function togglePinnedState(state: PersonalizationState, featureId: string): PersonalizationState {
  const exists = state.pinned.includes(featureId);
  return {
    ...state,
    pinned: exists
      ? state.pinned.filter((id) => id !== featureId)
      : [featureId, ...state.pinned].slice(0, 12),
  };
}

export function recordFeatureUsageState(
  state: PersonalizationState,
  featureId: string,
  label: string,
  now = Date.now()
): PersonalizationState {
  const nextRecent = [featureId, ...state.recentIds.filter((id) => id !== featureId)].slice(0, 25);
  const nextCounts = {
    ...state.usageCounts,
    [featureId]: (state.usageCounts[featureId] ?? 0) + 1,
  };
  const nextHistory: UsageHistoryEntry[] = [
    { featureId, timestamp: now, label },
    ...state.history,
  ].slice(0, 40);

  return {
    ...state,
    recentIds: nextRecent,
    usageCounts: nextCounts,
    history: nextHistory,
    lastTask: { featureId, label, timestamp: now },
  };
}

export function recordSearchQueryState(
  state: PersonalizationState,
  query: string
): PersonalizationState {
  const clean = query.trim().slice(0, 64);
  if (clean.length < 2) return state;
  const lower = clean.toLowerCase();
  const next = [
    clean,
    ...state.recentSearches.filter((item) => item.toLowerCase() !== lower),
  ].slice(0, 8);
  return {
    ...state,
    recentSearches: next,
  };
}

export function clearSearchHistoryState(state: PersonalizationState): PersonalizationState {
  return {
    ...state,
    recentSearches: [],
  };
}

export function savePipelineTemplateState(
  state: PersonalizationState,
  name: string,
  steps: PipelineStep[],
  now = Date.now()
): PersonalizationState {
  const clean = name.trim().slice(0, 56);
  if (!clean || steps.length === 0) return state;
  const template: SavedPipelineTemplate = {
    id: `tpl-${now}-${Math.random().toString(36).slice(2, 6)}`,
    name: clean,
    steps: steps.map((s) => ({ ...s })),
    createdAt: now,
  };
  return {
    ...state,
    savedPipelines: [template, ...state.savedPipelines].slice(0, 16),
  };
}

export function deletePipelineTemplateState(
  state: PersonalizationState,
  templateId: string
): PersonalizationState {
  return {
    ...state,
    savedPipelines: state.savedPipelines.filter((tpl) => tpl.id !== templateId),
  };
}

export function updateUiPreferencesState(
  state: PersonalizationState,
  patch: Partial<UiPreferences>
): PersonalizationState {
  return {
    ...state,
    preferences: {
      ...state.preferences,
      ...patch,
    },
  };
}

export function createCollectionState(
  state: PersonalizationState,
  name: string,
  now = Date.now()
): PersonalizationState {
  const clean = name.trim().slice(0, 48);
  if (!clean) return state;
  const col: CustomCollection = {
    id: `col-${now}-${Math.random().toString(36).slice(2, 6)}`,
    name: clean,
    featureIds: [],
    createdAt: now,
  };
  return {
    ...state,
    collections: [...state.collections, col].slice(0, 20),
  };
}

export function toggleFeatureInCollectionState(
  state: PersonalizationState,
  collectionId: string,
  featureId: string
): PersonalizationState {
  return {
    ...state,
    collections: state.collections.map((c) => {
      if (c.id !== collectionId) return c;
      const has = c.featureIds.includes(featureId);
      return {
        ...c,
        featureIds: has
          ? c.featureIds.filter((id) => id !== featureId)
          : [...c.featureIds, featureId].slice(0, 40),
      };
    }),
  };
}

export function deleteCollectionState(
  state: PersonalizationState,
  collectionId: string
): PersonalizationState {
  return {
    ...state,
    collections: state.collections.filter((c) => c.id !== collectionId),
  };
}
