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

export interface PersonalizationState {
  version: number;
  favorites: string[];
  pinned: string[];
  recentIds: string[];
  usageCounts: Record<string, number>;
  history: UsageHistoryEntry[];
  collections: CustomCollection[];
  lastTask: LastTaskState | null;
}

export const PERSONALIZATION_STORAGE_KEY = 'pocketpdf.personalization.v1';

export const DEFAULT_PERSONALIZATION_STATE: PersonalizationState = {
  version: 1,
  favorites: ['merge', 'targetCompress', 'piiRedactor', 'pdfSecurity'],
  pinned: ['merge', 'targetCompress', 'visualSign'],
  recentIds: [],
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
  lastTask: null,
};

export function createInitialPersonalizationState(): PersonalizationState {
  return {
    ...DEFAULT_PERSONALIZATION_STATE,
    favorites: [...DEFAULT_PERSONALIZATION_STATE.favorites],
    pinned: [...DEFAULT_PERSONALIZATION_STATE.pinned],
    recentIds: [],
    usageCounts: {},
    history: [],
    collections: DEFAULT_PERSONALIZATION_STATE.collections.map((c) => ({
      ...c,
      featureIds: [...c.featureIds],
    })),
    lastTask: null,
  };
}

export function sanitizePersonalizationState(raw: unknown): PersonalizationState {
  const base = createInitialPersonalizationState();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<PersonalizationState>;

  const strArray = (val: unknown, fallback: string[], limit = 60): string[] =>
    Array.isArray(val)
      ? Array.from(new Set(val.filter((x): x is string => typeof x === 'string' && x.length > 0))).slice(0, limit)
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
    usageCounts,
    history,
    collections,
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
