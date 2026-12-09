import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Compass,
  FilePlus2,
  History,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { queryFeatures } from '../core/featureDiscovery';
import {
  FEATURE_CATEGORY_MAP,
  FEATURE_REGISTRY,
  isFeatureRunnable,
  type FeatureRegistryItem,
} from '../core/featureRegistry';
import type { PersonalizationState } from '../core/personalization';
import {
  getRelatedFeatures,
  SEARCH_SUGGESTION_QUERIES,
} from '../core/uxArchitecture';
import { getFeatureIconComponent } from './featureIcons';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  personalization: PersonalizationState;
  onLaunchFeature: (item: FeatureRegistryItem) => void;
  onOpenFeatureCenter: () => void;
  onLoadDemo: () => void;
  onRequestPanicWipe: () => void;
  onRecordSearch?: (query: string) => void;
  onClearSearchHistory?: () => void;
  hasLoadedFiles: boolean;
}

type PaletteEntry =
  | {
      kind: 'feature';
      id: string;
      feature: FeatureRegistryItem;
      section: string;
      matchHint?: string;
    }
  | {
      kind: 'action';
      id: string;
      title: string;
      subtitle: string;
      section: string;
      icon: 'demo' | 'center' | 'wipe';
      disabled?: boolean;
      onRun: () => void;
    };

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  personalization,
  onLaunchFeature,
  onOpenFeatureCenter,
  onLoadDemo,
  onRequestPanicWipe,
  onRecordSearch,
  onClearSearchHistory,
  hasLoadedFiles,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const trimmed = query.trim();
    const list: PaletteEntry[] = [];

    if (!trimmed) {
      // Quick actions
      list.push(
        {
          kind: 'action',
          id: 'act-feature-center',
          title: 'Open Feature Discovery Center',
          subtitle: `Browse all ${FEATURE_REGISTRY.length} tools organized across 8 domains`,
          section: 'Quick Actions',
          icon: 'center',
          onRun: () => {
            onOpenFeatureCenter();
            onClose();
          },
        },
        {
          kind: 'action',
          id: 'act-load-demo',
          title: 'Load Demo PDF Document',
          subtitle: 'Generate a local sample PDF in browser memory',
          section: 'Quick Actions',
          icon: 'demo',
          onRun: () => {
            onLoadDemo();
            onClose();
          },
        }
      );

      // Recently used features
      const recentItems = personalization.recentIds
        .map((id) => FEATURE_REGISTRY.find((f) => f.id === id))
        .filter((f): f is FeatureRegistryItem => Boolean(f))
        .slice(0, 4);

      for (const f of recentItems) {
        list.push({
          kind: 'feature',
          id: `recent-${f.id}`,
          feature: f,
          section: 'Recently Used',
        });
      }

      // Recommended / popular
      const seen = new Set(recentItems.map((f) => f.id));
      const recs = [...FEATURE_REGISTRY]
        .filter((f) => isFeatureRunnable(f) && !seen.has(f.id))
        .sort((a, b) => {
          const scoreA = a.popularRank + (personalization.usageCounts[a.id] ?? 0) * 6;
          const scoreB = b.popularRank + (personalization.usageCounts[b.id] ?? 0) * 6;
          return scoreB - scoreA;
        });
      for (const f of recs.slice(0, 6)) {
        list.push({
          kind: 'feature',
          id: `rec-${f.id}`,
          feature: f,
          section: 'Popular & Recommended',
        });
      }

      if (hasLoadedFiles) {
        list.push({
          kind: 'action',
          id: 'act-panic-wipe',
          title: 'Clear Session & Overwrite Buffers',
          subtitle: 'Remove loaded PDFs and receipts from active session',
          section: 'Vault Controls',
          icon: 'wipe',
          onRun: () => {
            onClose();
            onRequestPanicWipe();
          },
        });
      }

      return list;
    }

    const results = queryFeatures(FEATURE_REGISTRY, {
      query: trimmed,
      statusFilter: 'all',
      sortBy: 'relevance',
      favoriteIds: new Set(personalization.favorites),
      recentIds: personalization.recentIds,
      usageCounts: personalization.usageCounts,
    }).slice(0, 14);
    for (const r of results) {
      list.push({
        kind: 'feature',
        id: `search-${r.item.id}`,
        feature: r.item,
        section: r.item.status === 'COMING_SOON' ? 'Planned Roadmap' : 'Matching Tools',
        matchHint: r.matchedReasons[0],
      });
    }

    if (list.length > 0 && results[0] && isFeatureRunnable(results[0].item)) {
      const shownIds = new Set(results.map((r) => r.item.id));
      const related = getRelatedFeatures(results[0].item.id, 3).filter(
        (rel) => !shownIds.has(rel.id)
      );
      for (const rel of related) {
        list.push({
          kind: 'feature',
          id: `rel-${rel.id}`,
          feature: rel,
          section: 'Related Tools',
          matchHint: `Related to ${results[0].item.shortTitle}`,
        });
      }
    }

    return list;
  }, [
    query,
    personalization,
    hasLoadedFiles,
    onClose,
    onLoadDemo,
    onOpenFeatureCenter,
    onRequestPanicWipe,
  ]);

  useEffect(() => {
    setSelectedIndex((prev) => {
      if (entries.length === 0) return 0;
      return Math.min(prev, entries.length - 1);
    });
  }, [entries.length]);

  const executeEntry = (entry: PaletteEntry) => {
    if (query.trim().length >= 2) {
      onRecordSearch?.(query.trim());
    }
    if (entry.kind === 'action') {
      entry.onRun();
      return;
    }
    onLaunchFeature(entry.feature);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (entries.length === 0 ? 0 : (prev + 1) % entries.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          entries.length === 0 ? 0 : (prev - 1 + entries.length) % entries.length
        );
      } else if (e.key === 'Enter' && entries[selectedIndex]) {
        e.preventDefault();
        executeEntry(entries[selectedIndex]);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, entries, selectedIndex, onClose, query]);

  if (!open) return null;

  const groupedSections: Array<{ section: string; items: Array<{ entry: PaletteEntry; idx: number }> }> = [];
  const sectionMap = new Map<string, Array<{ entry: PaletteEntry; idx: number }>>();
  entries.forEach((entry, idx) => {
    let bucket = sectionMap.get(entry.section);
    if (!bucket) {
      bucket = [];
      sectionMap.set(entry.section, bucket);
      groupedSections.push({ section: entry.section, items: bucket });
    }
    bucket.push({ entry, idx });
  });

  const liveCount = FEATURE_REGISTRY.filter(isFeatureRunnable).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Universal Offline Search"
      className="fixed inset-0 z-50 flex items-start justify-center pt-10 sm:pt-16 px-3 sm:px-4 bg-[#050816]/82 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl glass-card-elevated border border-slate-700/90 overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-800 bg-[#050816]/75">
          <Search className="w-5 h-5 text-[#00E5FF] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder='Try "make pdf smaller", "remove metadata", "compare contracts", "AES-256"...'
            aria-label="Search tools, intents, formats, and commands"
            className="flex-1 bg-transparent text-sm sm:text-base text-slate-100 placeholder:text-slate-500 focus:outline-none min-h-[42px]"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search query"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Universal Search"
            className="min-h-[36px] px-2.5 rounded-lg border border-slate-700 bg-[#0b1229] text-xs font-mono text-slate-400 hover:text-slate-100 transition-colors"
          >
            Esc
          </button>
        </div>

        {/* Recent Searches & Intent Suggestions Bar (Shown when query is empty) */}
        {!query.trim() && (
          <div className="px-4 py-3 border-b border-slate-800/80 bg-[#050816]/45 space-y-2.5">
            {personalization.recentSearches.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1.5">
                    <History className="w-3 h-3 text-[#00E5FF]" aria-hidden="true" />
                    Recent Searches
                  </span>
                  {onClearSearchHistory && (
                    <button
                      type="button"
                      onClick={onClearSearchHistory}
                      className="text-[11px] text-slate-500 hover:text-slate-200 transition-colors"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {personalization.recentSearches.map((recentQ) => (
                    <button
                      key={recentQ}
                      type="button"
                      onClick={() => {
                        setQuery(recentQ);
                        setSelectedIndex(0);
                      }}
                      className="min-h-[32px] px-2.5 rounded-lg border border-slate-700/80 bg-[#0b1229] text-xs text-slate-200 hover:border-[#00E5FF]/55 hover:text-[#00E5FF] transition-colors"
                    >
                      {recentQ}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Try asking in plain English
              </span>
              <div className="flex flex-wrap gap-1.5">
                {SEARCH_SUGGESTION_QUERIES.slice(0, 6).map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => {
                      setQuery(suggestion);
                      setSelectedIndex(0);
                    }}
                    className="min-h-[32px] px-2.5 rounded-lg border border-slate-800 bg-[#050816] text-xs text-slate-300 hover:border-[#00E5FF]/50 hover:text-slate-100 transition-colors"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Results List */}
        <div
          role="listbox"
          aria-label="Search results"
          className="max-h-[56vh] overflow-y-auto p-2 space-y-3"
        >
          {entries.length === 0 ? (
            <div className="px-4 py-8 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-200">
                No tools match &ldquo;{query}&rdquo;
              </p>
              <p className="text-xs text-slate-400">
                Try a plain-English goal or format — search works 100% offline with typo tolerance.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                {SEARCH_SUGGESTION_QUERIES.slice(0, 5).map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => {
                      setQuery(suggestion);
                      setSelectedIndex(0);
                    }}
                    className="min-h-[34px] px-3 rounded-lg border border-slate-700 bg-[#050816] text-xs text-slate-200 hover:border-[#00E5FF]/55 hover:text-[#00E5FF] transition-colors"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            groupedSections.map((group) => (
              <div key={group.section} className="space-y-1">
                <div className="px-3 pt-1 pb-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {group.section}
                </div>
                {group.items.map(({ entry, idx }) => {
                  const isSelected = idx === selectedIndex;

                  if (entry.kind === 'action') {
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setSelectedIndex(idx)}
                        onClick={() => executeEntry(entry)}
                        className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors min-h-[50px] ${
                          isSelected
                            ? 'bg-[#00E5FF]/14 border border-[#00E5FF]/45 text-slate-50'
                            : 'border border-transparent text-slate-200 hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-[#050816] text-[#00E5FF]">
                            {entry.icon === 'center' ? (
                              <Compass className="w-4 h-4" aria-hidden="true" />
                            ) : entry.icon === 'demo' ? (
                              <FilePlus2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                            ) : (
                              <Trash2 className="w-4 h-4 text-rose-400" aria-hidden="true" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">{entry.title}</p>
                            <p className="text-xs text-slate-400 truncate">{entry.subtitle}</p>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                      </button>
                    );
                  }

                  const feat = entry.feature;
                  const Icon = getFeatureIconComponent(feat.iconKey);
                  const isFav = personalization.favorites.includes(feat.id);
                  const isRecent = personalization.recentIds.includes(feat.id);
                  const runnable = isFeatureRunnable(feat);

                  return (
                    <button
                      key={entry.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => executeEntry(entry)}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors min-h-[54px] ${
                        isSelected
                          ? 'bg-[#00E5FF]/14 border border-[#00E5FF]/45 text-slate-50'
                          : 'border border-transparent text-slate-200 hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                            runnable
                              ? 'border-slate-700/80 bg-[#050816] text-[#00E5FF]'
                              : 'border-slate-800 bg-[#050816]/60 text-slate-500'
                          }`}
                        >
                          <Icon className="w-4 h-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-sm font-medium truncate">{feat.name}</span>
                            {isFav && (
                              <Star
                                className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            {isRecent && !isFav && (
                              <Clock className="w-3 h-3 text-slate-500 shrink-0" aria-hidden="true" />
                            )}
                          </div>
                          <p className="text-xs text-slate-400 truncate">
                            {FEATURE_CATEGORY_MAP.get(feat.categoryId)?.name ?? feat.categoryId} ·{' '}
                            {feat.description}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-[11px] font-medium ${
                            runnable ? 'text-emerald-400' : 'text-violet-300'
                          }`}
                        >
                          {runnable ? 'Open' : 'Planned'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                      </div>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Footer Hints */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t border-slate-800 bg-[#050816]/85 text-[11px] text-slate-400">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-slate-700 bg-[#0b1229] px-1.5 py-0.5 font-mono text-[10px]">
                ↑↓
              </kbd>
              Navigate
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-slate-700 bg-[#0b1229] px-1.5 py-0.5 font-mono text-[10px]">
                Enter
              </kbd>
              Open
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-slate-400">
            <Sparkles className="w-3 h-3 text-[#00E5FF]" aria-hidden="true" />
            {liveCount} live tools · 100% offline search
          </span>
        </div>
      </div>
    </div>
  );
};
