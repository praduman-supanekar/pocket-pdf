import { useCallback, useEffect, useState } from 'react';
import type { PipelineStep } from '../core/pipeline';
import {
  clearSearchHistoryState,
  createCollectionState,
  createInitialPersonalizationState,
  deleteCollectionState,
  deletePipelineTemplateState,
  PERSONALIZATION_STORAGE_KEY,
  recordFeatureUsageState,
  recordSearchQueryState,
  sanitizePersonalizationState,
  savePipelineTemplateState,
  toggleFavoriteState,
  toggleFeatureInCollectionState,
  togglePinnedState,
  updateUiPreferencesState,
  type PersonalizationState,
  type UiPreferences,
} from '../core/personalization';

function readStoredPersonalization(): PersonalizationState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createInitialPersonalizationState();
  }
  try {
    const raw = window.localStorage.getItem(PERSONALIZATION_STORAGE_KEY);
    if (!raw) return createInitialPersonalizationState();
    return sanitizePersonalizationState(JSON.parse(raw));
  } catch {
    return createInitialPersonalizationState();
  }
}

export function usePersonalization() {
  const [state, setState] = useState<PersonalizationState>(() => readStoredPersonalization());

  useEffect(() => {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(PERSONALIZATION_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage quota full or restricted; keep in-memory state working seamlessly
    }
  }, [state]);

  const toggleFavorite = useCallback((featureId: string) => {
    setState((prev) => toggleFavoriteState(prev, featureId));
  }, []);

  const togglePinned = useCallback((featureId: string) => {
    setState((prev) => togglePinnedState(prev, featureId));
  }, []);

  const recordUsage = useCallback((featureId: string, label: string) => {
    setState((prev) => recordFeatureUsageState(prev, featureId, label));
  }, []);

  const recordSearch = useCallback((query: string) => {
    setState((prev) => recordSearchQueryState(prev, query));
  }, []);

  const clearSearchHistory = useCallback(() => {
    setState((prev) => clearSearchHistoryState(prev));
  }, []);

  const savePipelineTemplate = useCallback((name: string, steps: PipelineStep[]) => {
    setState((prev) => savePipelineTemplateState(prev, name, steps));
  }, []);

  const deletePipelineTemplate = useCallback((templateId: string) => {
    setState((prev) => deletePipelineTemplateState(prev, templateId));
  }, []);

  const updatePreferences = useCallback((patch: Partial<UiPreferences>) => {
    setState((prev) => updateUiPreferencesState(prev, patch));
  }, []);

  const createCollection = useCallback((name: string) => {
    setState((prev) => createCollectionState(prev, name));
  }, []);

  const toggleInCollection = useCallback((collectionId: string, featureId: string) => {
    setState((prev) => toggleFeatureInCollectionState(prev, collectionId, featureId));
  }, []);

  const removeCollection = useCallback((collectionId: string) => {
    setState((prev) => deleteCollectionState(prev, collectionId));
  }, []);

  const resetPersonalization = useCallback(() => {
    setState(createInitialPersonalizationState());
  }, []);

  return {
    state,
    toggleFavorite,
    togglePinned,
    recordUsage,
    recordSearch,
    clearSearchHistory,
    savePipelineTemplate,
    deletePipelineTemplate,
    updatePreferences,
    createCollection,
    toggleInCollection,
    removeCollection,
    resetPersonalization,
  };
}
