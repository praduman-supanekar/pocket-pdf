import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Command,
  Compass,
  CornerDownLeft,
  FileSearch,
  FolderKanban,
  Layers,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { queryFeatures } from '../core/featureDiscovery';
import {
  FEATURE_CATEGORIES,
  FEATURE_CATEGORY_MAP,
  FEATURE_REGISTRY,
  isFeatureRunnable,
  type FeatureCategoryId,
  type FeatureRegistryItem,
} from '../core/featureRegistry';
import type { NavSection } from '../types/session';
import { getFeatureIconComponent } from './featureIcons';
import { TOOLS } from './toolRegistry';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onLaunchFeature: (item: FeatureRegistryItem) => void;
  onSelectSection: (section: NavSection) => void;
  onJumpToCategory?: (catId: FeatureCategoryId) => void;
  onLoadDemo: () => void;
  onRequestPanicWipe: () => void;
  hasActiveData: boolean;
  favoriteIds: string[];
  recentIds: string[];
}

interface PaletteEntry {
  id: string;
  kind: 'feature' | 'category' | 'nav' | 'action';
  title: string;
  subtitle: string;
  badge: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
  destructive?: boolean;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  onLaunchFeature,
  onSelectSection,
  onJumpToCategory,
  onLoadDemo,
  onRequestPanicWipe,
  hasActiveData,
  favoriteIds,
  recentIds,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      const timer = setTimeout(() => inputRef.current?.focus(), 20);
      return () => clearTimeout(timer);
    }
  }, [open]);

  const favSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const navAndActionEntries = useMemo<PaletteEntry[]>(
    () => [
      {
        id: 'nav-features',
        kind: 'nav',
        title: 'Open Feature Discovery Center',
        subtitle: `Explore all ${FEATURE_REGISTRY.length} features across ${FEATURE_CATEGORIES.length} PDF domains.`,
        badge: 'Discovery',
        icon: Compass,
        onSelect: () => {
          onSelectSection('features');
          onClose();
        },
      },
      {
        id: 'nav-studio',
        kind: 'nav',
        title: 'Open Tool Studio',
        subtitle: 'Interactive PDF workspace for editing, converting, signing, and redacting.',
        badge: 'Workspace',
        icon: Wrench,
        onSelect: () => {
          onSelectSection('studio');
          onClose();
        },
      },
      {
        id: 'nav-reader',
        kind: 'nav',
        title: 'Open Mobile PDF Reader',
        subtitle: 'Offline page-by-page viewer with zoom, search, and Dark Mode invert.',
        badge: 'Workspace',
        icon: BookOpen,
        onSelect: () => {
          onSelectSection('reader');
          onClose();
        },
      },
      {
        id: 'nav-pipeline',
        kind: 'nav',
        title: 'Open Batch Pipeline Studio',
        subtitle: 'Chain multiple offline PDF transformations into a single deterministic run.',
        badge: 'Workspace',
        icon: Layers,
        onSelect: () => {
          onSelectSection('pipeline');
          onClose();
        },
      },
      {
        id: 'nav-receipts',
        kind: 'nav',
        title: 'View SHA-256 Privacy Receipts',
        subtitle: 'Inspect cryptographic proof hashes and byte deltas from this session.',
        badge: 'Workspace',
        icon: ShieldCheck,
        onSelect: () => {
          onSelectSection('receipts');
          onClose();
        },
      },
      {
        id: 'nav-metadata',
        kind: 'nav',
        title: 'Open Metadata Inspector',
        subtitle: 'Inspect raw document /Info fields and scrub author/creator traces.',
        badge: 'Workspace',
        icon: FileSearch,
        onSelect: () => {
          onSelectSection('metadata');
          onClose();
        },
      },
      {
        id: 'action-demo',
        kind: 'action',
        title: 'Load Demo PDF into Vault',
        subtitle: 'Generate a 4-page sample PDF locally in memory for instant offline testing.',
        badge: 'Quick Action',
        icon: Sparkles,
        onSelect: () => {
          onLoadDemo();
          onClose();
        },
      },
      {
        id: 'action-panic',
        kind: 'action',
        title: 'Vault Panic Wipe (Zeroize RAM)',
        subtitle: hasActiveData
          ? 'Overwrite loaded PDF byte buffers with zeroes, clear receipts & share inbox cache.'
          : 'Zeroize memory buffers and clear local share inbox cache immediately.',
        badge: 'Security',
        icon: Trash2,
        destructive: true,
        onSelect: () => {
          onClose();
          onRequestPanicWipe();
        },
      },
    ],
    [hasActiveData, onClose, onLoadDemo, onRequestPanicWipe, onSelectSection]
  );

  const filtered = useMemo<PaletteEntry[]>(() => {
    const q = query.trim().toLowerCase();

    if (!q) {
      // Show Recently Used + Favorites + Core Navigation cleanly when opened
      const seen = new Set<string>();
      const quickFeatures: PaletteEntry[] = [];

      const pushFeature = (feat: FeatureRegistryItem, badgePrefix?: string) => {
        if (seen.has(feat.id) || !isFeatureRunnable(feat)) return;
        seen.add(feat.id);
        quickFeatures.push({
          id: `feat-${feat.id}`,
          kind: 'feature',
          title: feat.name,
          subtitle: feat.description,
          badge: badgePrefix ?? FEATURE_CATEGORY_MAP.get(feat.categoryId)?.name ?? 'Tool',
          icon: getFeatureIconComponent(feat.iconKey),
          onSelect: () => {
            onLaunchFeature(feat);
            onClose();
          },
        });
      };

      for (const rId of recentIds.slice(0, 4)) {
        const item = FEATURE_REGISTRY.find((f) => f.id === rId);
        if (item) pushFeature(item, 'Recent');
      }
      for (const fId of favoriteIds.slice(0, 4)) {
        const item = FEATURE_REGISTRY.find((f) => f.id === fId);
        if (item) pushFeature(item, 'Favorite');
      }
      for (const feat of FEATURE_REGISTRY.slice(0, 6)) {
        if (quickFeatures.length >= 8) break;
        pushFeature(feat);
      }

      return [...quickFeatures, ...navAndActionEntries.slice(0, 4)];
    }

    // Typo-tolerant + intent-aware feature matches
    const matchedFeatures = queryFeatures(FEATURE_REGISTRY, {
      query: q,
      statusFilter: 'local',
      sortBy: 'relevance',
      favoriteIds: favSet,
      recentIds,
    })
      .slice(0, 10)
      .map((res): PaletteEntry => ({
        id: `feat-${res.item.id}`,
        kind: 'feature',
        title: res.item.name,
        subtitle: res.item.description,
        badge: res.matchedReasons[0] ?? FEATURE_CATEGORY_MAP.get(res.item.categoryId)?.name ?? 'Tool',
        icon: getFeatureIconComponent(res.item.iconKey),
        onSelect: () => {
          onLaunchFeature(res.item);
          onClose();
        },
      }));

    // Matching Categories (open Feature Center filtered to domain)
    const matchedCategories: PaletteEntry[] = FEATURE_CATEGORIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q)
    )
      .slice(0, 3)
      .map((c) => ({
        id: `cat-${c.id}`,
        kind: 'category',
        title: `Browse Category: ${c.name}`,
        subtitle: c.description,
        badge: 'Category',
        icon: FolderKanban,
        onSelect: () => {
          if (onJumpToCategory) {
            onJumpToCategory(c.id);
          } else {
            onSelectSection('features');
          }
          onClose();
        },
      }));

    // Matching Workspace Nav & Actions
    const matchedNav = navAndActionEntries.filter(
      (entry) =>
        entry.title.toLowerCase().includes(q) ||
        entry.subtitle.toLowerCase().includes(q) ||
        entry.badge.toLowerCase().includes(q)
    );

    return [...matchedFeatures, ...matchedCategories, ...matchedNav].slice(0, 14);
  }, [
    favSet,
    favoriteIds,
    navAndActionEntries,
    onClose,
    onJumpToCategory,
    onLaunchFeature,
    onSelectSection,
    query,
    recentIds,
  ]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter' && filtered[selectedIndex]) {
        e.preventDefault();
        filtered[selectedIndex].onSelect();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filtered, onClose, open, selectedIndex]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Universal Command Palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 backdrop-blur-sm px-3 pt-[10vh] pb-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl rounded-2xl border border-[#00E5FF]/35 bg-[#070d22]/98 shadow-[0_24px_80px_-12px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Search Header */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-800/90">
          <Search className="w-5 h-5 text-[#00E5FF] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${FEATURE_REGISTRY.length} features, categories, intents ("make pdf smaller")...`}
            aria-label="Search commands, categories, and PDF features"
            className="flex-1 bg-transparent text-sm sm:text-base text-slate-100 placeholder:text-slate-500 focus:outline-none min-w-0"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Results List */}
        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-1">
              <p className="text-sm font-medium text-slate-300">No matching feature or command</p>
              <p className="text-xs text-slate-500">
                Try phrases like &ldquo;make pdf smaller&rdquo;, &ldquo;remove personal information&rdquo;,
                &ldquo;extract tables&rdquo;, or &ldquo;aadhaar&rdquo;.
              </p>
            </div>
          ) : (
            filtered.map((entry, idx) => {
              const Icon = entry.icon;
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={entry.onSelect}
                  className={`w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors min-h-[48px] ${
                    isSelected
                      ? entry.destructive
                        ? 'bg-rose-500/15 border border-rose-500/40 text-rose-100'
                        : 'bg-[#00E5FF]/14 border border-[#00E5FF]/40 text-slate-50'
                      : 'border border-transparent text-slate-200 hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                        entry.destructive
                          ? 'border-rose-500/35 bg-rose-500/10 text-rose-400'
                          : isSelected
                            ? 'border-[#00E5FF]/40 bg-[#00E5FF]/15 text-[#00E5FF]'
                            : 'border-slate-700/80 bg-[#050816] text-slate-400'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{entry.title}</p>
                      <p className="text-xs text-slate-400 truncate">{entry.subtitle}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono text-slate-400">
                      {entry.badge === 'Favorite' && (
                        <Star className="w-3 h-3 text-amber-300 fill-amber-300" aria-hidden="true" />
                      )}
                      {entry.badge}
                    </span>
                    {isSelected && (
                      <CornerDownLeft className="w-3.5 h-3.5 text-[#00E5FF]" aria-hidden="true" />
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="px-4 py-2.5 border-t border-slate-800/90 bg-[#050816]/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <Command className="w-3 h-3 text-[#00E5FF]" aria-hidden="true" />
            <span>↑ ↓ navigate · Enter launch · Esc close</span>
          </span>
          <span className="font-mono tabular-nums text-slate-400">
            100% Local · {TOOLS.length} Studio Tools · {FEATURE_CATEGORIES.length} Domains
          </span>
        </div>
      </div>
    </div>
  );
};
