import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  FolderPlus,
  History,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  getDistinctFormats,
  queryFeatures,
  SUGGESTED_INTENT_PROMPTS,
  type DiscoveryFilterStatus,
  type DiscoverySortBy,
} from '../core/featureDiscovery';
import {
  FEATURE_CATEGORIES,
  FEATURE_CATEGORY_MAP,
  FEATURE_REGISTRY,
  getCategoryCounts,
  getFeatureById,
  isFeatureRunnable,
  type FeatureCategoryId,
  type FeatureRegistryItem,
} from '../core/featureRegistry';
import type { PersonalizationState } from '../core/personalization';
import {
  DOMAIN_SUPER_GROUPS,
  getDomainGroupForCategory,
  getRelatedFeatures,
  type DomainSuperGroupId,
} from '../core/uxArchitecture';
import { CategorySidebarPanel } from './CategorySidebarPanel';
import { FeatureCard } from './FeatureCard';
import { getFeatureIconComponent } from './featureIcons';
import { ActionButton } from './ui/ActionButton';

interface FeatureCenterViewProps {
  personalization: PersonalizationState;
  requestedCategoryId?: FeatureCategoryId | null;
  onClearRequestedCategory?: () => void;
  requestedDomainGroupId?: DomainSuperGroupId | null;
  onClearRequestedDomainGroup?: () => void;
  onToggleFavorite: (id: string) => void;
  onTogglePinned: (id: string) => void;
  onCreateCollection: (name: string) => void;
  onToggleInCollection: (collectionId: string, featureId: string) => void;
  onRemoveCollection: (collectionId: string) => void;
  onLaunchFeature: (item: FeatureRegistryItem) => void;
  onOpenCommandPalette: () => void;
}

const PAGE_SIZE = 24;

const STATUS_FILTER_OPTIONS: Array<{ id: DiscoveryFilterStatus; label: string }> = [
  { id: 'all', label: 'All Features' },
  { id: 'available', label: 'Available' },
  { id: 'coming_soon', label: 'Coming Soon' },
  { id: 'experimental', label: 'Experimental' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'recent', label: 'Recently Used' },
  { id: 'local', label: '100% Local' },
];

const SORT_OPTIONS: Array<{ id: DiscoverySortBy; label: string }> = [
  { id: 'popular', label: 'Most Popular' },
  { id: 'relevance', label: 'Best Match' },
  { id: 'alphabetical', label: 'Alphabetical (A–Z)' },
  { id: 'most-used', label: 'Most Used' },
  { id: 'recently-used', label: 'Recently Used' },
  { id: 'newest', label: 'Newest Added' },
  { id: 'category', label: 'Category Order' },
];

type QuickRailTab = 'recent' | 'popular' | 'favorites' | 'recommended' | 'collections';

export const FeatureCenterView: React.FC<FeatureCenterViewProps> = ({
  personalization,
  requestedCategoryId,
  onClearRequestedCategory,
  requestedDomainGroupId,
  onClearRequestedDomainGroup,
  onToggleFavorite,
  onTogglePinned,
  onCreateCollection,
  onToggleInCollection,
  onRemoveCollection,
  onLaunchFeature,
  onOpenCommandPalette,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<DiscoveryFilterStatus>('all');
  const [selectedDomainGroup, setSelectedDomainGroup] = useState<DomainSuperGroupId | 'all'>('all');
  const [selectedCategory, setSelectedCategory] = useState<FeatureCategoryId | 'all'>('all');

  useEffect(() => {
    if (requestedCategoryId) {
      setSelectedCategory(requestedCategoryId);
      const grp = getDomainGroupForCategory(requestedCategoryId);
      setSelectedDomainGroup(grp ? grp.id : 'all');
      setStatusFilter('all');
      setSearchQuery('');
      setPage(1);
      onClearRequestedCategory?.();
    }
  }, [onClearRequestedCategory, requestedCategoryId]);

  useEffect(() => {
    if (requestedDomainGroupId) {
      setSelectedDomainGroup(requestedDomainGroupId);
      setSelectedCategory('all');
      setStatusFilter('all');
      setSearchQuery('');
      setPage(1);
      onClearRequestedDomainGroup?.();
    }
  }, [onClearRequestedDomainGroup, requestedDomainGroupId]);
  const [inputFormat, setInputFormat] = useState('all');
  const [outputFormat, setOutputFormat] = useState('all');
  const [sortBy, setSortBy] = useState<DiscoverySortBy>('popular');
  const [quickTab, setQuickTab] = useState<QuickRailTab>('recommended');
  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(null);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [page, setPage] = useState(1);
  const [detailItem, setDetailItem] = useState<FeatureRegistryItem | null>(null);
  const [mobileCatsOpen, setMobileCatsOpen] = useState(false);

  const categoryCounts = useMemo(() => getCategoryCounts(FEATURE_REGISTRY), []);
  const { inputs: availableInputFormats, outputs: availableOutputFormats } = useMemo(
    () => getDistinctFormats(FEATURE_REGISTRY),
    []
  );

  const favoriteSet = useMemo(() => new Set(personalization.favorites), [personalization.favorites]);
  const pinnedSet = useMemo(() => new Set(personalization.pinned), [personalization.pinned]);

  const activeCollection = useMemo(
    () => personalization.collections.find((c) => c.id === activeCollectionId) ?? null,
    [activeCollectionId, personalization.collections]
  );

  const collectionFeatureSet = useMemo(
    () => (activeCollection ? new Set(activeCollection.featureIds) : null),
    [activeCollection]
  );

  const effectiveSort: DiscoverySortBy =
    searchQuery.trim() && sortBy === 'popular' ? 'relevance' : sortBy;

  const domainFilteredRegistry = useMemo(() => {
    if (selectedDomainGroup === 'all' || selectedCategory !== 'all') {
      return FEATURE_REGISTRY;
    }
    const group = DOMAIN_SUPER_GROUPS.find((g) => g.id === selectedDomainGroup);
    if (!group) return FEATURE_REGISTRY;
    const allowed = new Set(group.categoryIds);
    return FEATURE_REGISTRY.filter((item) => allowed.has(item.categoryId));
  }, [selectedDomainGroup, selectedCategory]);

  const queryResults = useMemo(
    () =>
      queryFeatures(domainFilteredRegistry, {
        query: searchQuery,
        statusFilter,
        categoryId: selectedCategory,
        inputFormat,
        outputFormat,
        sortBy: effectiveSort,
        favoriteIds: favoriteSet,
        recentIds: personalization.recentIds,
        usageCounts: personalization.usageCounts,
        collectionFeatureIds: collectionFeatureSet,
      }),
    [
      domainFilteredRegistry,
      searchQuery,
      statusFilter,
      selectedCategory,
      inputFormat,
      outputFormat,
      effectiveSort,
      favoriteSet,
      personalization.recentIds,
      personalization.usageCounts,
      collectionFeatureSet,
    ]
  );

  const detailRelatedTools = useMemo(
    () => (detailItem ? getRelatedFeatures(detailItem.id, 3) : []),
    [detailItem]
  );

  const totalPages = Math.max(1, Math.ceil(queryResults.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedResults = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return queryResults.slice(start, start + PAGE_SIZE);
  }, [queryResults, safePage]);

  const availableCount = useMemo(
    () => FEATURE_REGISTRY.filter((f) => isFeatureRunnable(f)).length,
    []
  );

  const lastTaskItem = personalization.lastTask
    ? getFeatureById(personalization.lastTask.featureId)
    : undefined;

  const quickRailItems = useMemo<FeatureRegistryItem[]>(() => {
    if (quickTab === 'recent') {
      return personalization.recentIds
        .map((id) => getFeatureById(id))
        .filter((item): item is FeatureRegistryItem => Boolean(item))
        .slice(0, 6);
    }
    if (quickTab === 'favorites') {
      return personalization.favorites
        .map((id) => getFeatureById(id))
        .filter((item): item is FeatureRegistryItem => Boolean(item))
        .slice(0, 6);
    }
    if (quickTab === 'popular') {
      return [...FEATURE_REGISTRY]
        .filter((f) => isFeatureRunnable(f))
        .sort((a, b) => b.popularRank - a.popularRank)
        .slice(0, 6);
    }
    // Recommended: blend pinned + newest v3.5/v3.4 essentials
    const recIds = [
      ...personalization.pinned,
      'targetCompress',
      'piiRedactor',
      'posterTiler',
      'pageCanvasTemplates',
      'objectStructureLab',
      'batchZipProcessor',
    ];
    return Array.from(new Set(recIds))
      .map((id) => getFeatureById(id))
      .filter((item): item is FeatureRegistryItem => Boolean(item))
      .slice(0, 6);
  }, [personalization.favorites, personalization.pinned, personalization.recentIds, quickTab]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setSelectedDomainGroup('all');
    setSelectedCategory('all');
    setInputFormat('all');
    setOutputFormat('all');
    setActiveCollectionId(null);
    setSortBy('popular');
    setPage(1);
  };

  const handleCreateCollectionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCollectionName.trim()) return;
    onCreateCollection(newCollectionName);
    setNewCollectionName('');
  };

  return (
    <div className="space-y-6 min-w-0">
      {/* A. Welcome Header & Key Metrics Strip */}
      <section className="rounded-2xl border border-slate-800/85 bg-[#0b1229]/82 p-5 md:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#00E5FF]">
              <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>PocketPDF Discovery Architecture · 100% Local Registry</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-50">
              Feature Discovery Center
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Find any PDF tool in seconds by name, task goal, synonym, or format — architected to stay fast from 50 to 1,000+ offline tools.
            </p>
          </div>

          {/* 4-Cell Tabular KPI Strip */}
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
            <div className="rounded-xl border border-slate-800 bg-[#050816]/85 px-3.5 py-2.5">
              <dt className="text-[11px] text-slate-400">Live Features</dt>
              <dd className="text-lg font-mono font-bold tabular-nums text-slate-50">
                {availableCount}
                <span className="text-xs font-normal text-slate-500"> / {FEATURE_REGISTRY.length}</span>
              </dd>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#050816]/85 px-3.5 py-2.5">
              <dt className="text-[11px] text-slate-400">Categories</dt>
              <dd className="text-lg font-mono font-bold tabular-nums text-[#00E5FF]">
                {FEATURE_CATEGORIES.length}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#050816]/85 px-3.5 py-2.5">
              <dt className="text-[11px] text-slate-400">Recently Used</dt>
              <dd className="text-lg font-mono font-bold tabular-nums text-emerald-400">
                {personalization.recentIds.length}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#050816]/85 px-3.5 py-2.5">
              <dt className="text-[11px] text-slate-400">Favorites</dt>
              <dd className="text-lg font-mono font-bold tabular-nums text-amber-300">
                {personalization.favorites.length}
              </dd>
            </div>
          </dl>
        </div>

        {/* Continue Last Task Banner (Rendered when user has prior history) */}
        {lastTaskItem && isFeatureRunnable(lastTaskItem) && (
          <div className="rounded-xl border border-[#00E5FF]/30 bg-[#00E5FF]/8 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-200 min-w-0">
              <History className="w-4 h-4 text-[#00E5FF] shrink-0" aria-hidden="true" />
              <span className="text-slate-400">Continue Last Task:</span>
              <span className="font-semibold text-slate-50 truncate">{lastTaskItem.name}</span>
            </div>
            <ActionButton
              variant="primary"
              size="sm"
              icon={<ArrowRight className="w-3.5 h-3.5" />}
              onClick={() => onLaunchFeature(lastTaskItem)}
            >
              Resume Tool
            </ActionButton>
          </div>
        )}

        {/* B. Global Smart Intent Search */}
        <div className="space-y-3 pt-1">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#00E5FF]"
                aria-hidden="true"
              />
              <input
                type="text"
                role="searchbox"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder='Ask or search anything (e.g. "make PDF smaller", "remove personal info", "extract tables")...'
                aria-label="Global Smart Feature Search"
                className="w-full min-h-[46px] rounded-xl border border-slate-700/90 bg-[#050816] pl-10 pr-10 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#00E5FF] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setPage(1);
                  }}
                  aria-label="Clear smart search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
            <ActionButton
              variant="secondary"
              size="md"
              onClick={onOpenCommandPalette}
              className="shrink-0"
            >
              Command Palette (Ctrl+K)
            </ActionButton>
          </div>

          {/* "Find What You Need" Offline Intent Quick Prompts */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 mr-1">
              <Sparkles className="w-3.5 h-3.5 text-violet-300" aria-hidden="true" />
              Find what you need:
            </span>
            {SUGGESTED_INTENT_PROMPTS.map((intent) => (
              <button
                key={intent.query}
                type="button"
                onClick={() => {
                  setSearchQuery(intent.query);
                  setStatusFilter('all');
                  setSelectedCategory('all');
                  setPage(1);
                }}
                className={`min-h-[34px] px-3 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                  searchQuery.toLowerCase() === intent.query.toLowerCase()
                    ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                    : 'border-slate-800 bg-[#050816]/80 text-slate-300 hover:border-slate-700 hover:text-slate-100'
                }`}
              >
                {intent.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* C. Quick Access & Custom Collections Strip */}
      <section
        aria-label="Quick Access Tools"
        className="rounded-2xl border border-slate-800/85 bg-[#0b1229]/70 p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl border border-slate-800 bg-[#050816]">
            {(
              [
                { id: 'recommended', label: 'Recommended' },
                { id: 'recent', label: `Recently Used (${personalization.recentIds.length})` },
                { id: 'popular', label: 'Most Popular' },
                { id: 'favorites', label: `Favorites (${personalization.favorites.length})` },
                { id: 'collections', label: `Collections (${personalization.collections.length})` },
              ] as Array<{ id: QuickRailTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setQuickTab(tab.id)}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  quickTab === tab.id
                    ? 'bg-[#00E5FF] text-[#050816]'
                    : 'text-slate-300 hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeCollection && (
            <button
              type="button"
              onClick={() => setActiveCollectionId(null)}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-[#00E5FF]/45 bg-[#00E5FF]/10 text-xs font-medium text-[#00E5FF]"
            >
              <span>Kit: {activeCollection.name}</span>
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {quickTab === 'collections' ? (
          <div className="space-y-3">
            <form onSubmit={handleCreateCollectionSubmit} className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newCollectionName}
                onChange={(e) => setNewCollectionName(e.target.value)}
                placeholder="New custom collection (e.g. Tax Filing Kit)"
                aria-label="New custom collection name"
                className="flex-1 min-w-[200px] min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#00E5FF] focus:outline-none"
              />
              <ActionButton
                type="submit"
                variant="secondary"
                size="sm"
                icon={<Plus className="w-3.5 h-3.5 text-[#00E5FF]" />}
              >
                Create Kit
              </ActionButton>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {personalization.collections.map((col) => {
                const isSelected = activeCollectionId === col.id;
                return (
                  <div
                    key={col.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-3 ${
                      isSelected
                        ? 'border-[#00E5FF] bg-[#00E5FF]/10'
                        : 'border-slate-800 bg-[#050816]/80'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCollectionId(isSelected ? null : col.id);
                        setPage(1);
                      }}
                      className="flex-1 text-left min-w-0"
                    >
                      <p className="text-xs font-semibold text-slate-100 truncate">{col.name}</p>
                      <p className="text-[11px] font-mono tabular-nums text-slate-400">
                        {col.featureIds.length} tool{col.featureIds.length === 1 ? '' : 's'}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeCollectionId === col.id) setActiveCollectionId(null);
                        onRemoveCollection(col.id);
                      }}
                      aria-label={`Delete collection ${col.name}`}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : quickRailItems.length === 0 ? (
          <p className="text-xs text-slate-400 py-2">
            {quickTab === 'recent'
              ? 'Open any tool below or in Studio to build your local Recently Used rail.'
              : 'Star any feature card to keep your Favorites pinned right here.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {quickRailItems.map((item) => {
              const Icon = getFeatureIconComponent(item.iconKey);
              const cat = FEATURE_CATEGORY_MAP.get(item.categoryId);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    isFeatureRunnable(item) ? onLaunchFeature(item) : setDetailItem(item)
                  }
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-800/85 bg-[#050816]/80 px-3 py-2.5 text-left hover:border-[#00E5FF]/50 transition-colors min-h-[54px]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 text-[#00E5FF] shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-100 truncate">{item.name}</p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {cat?.name} · {item.inputFormats[0]} → {item.outputFormats[0]}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* D & E. Main Discovery Grid: Expandable Category Panel + Filterable Paginated Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Desktop Category Panel + Mobile Accordion Toggle */}
        <div className="lg:col-span-4 xl:col-span-3 space-y-3">
          <div className="lg:hidden">
            <button
              type="button"
              onClick={() => setMobileCatsOpen((prev) => !prev)}
              aria-expanded={mobileCatsOpen}
              className="w-full min-h-[44px] flex items-center justify-between gap-2 px-4 rounded-xl border border-slate-800 bg-[#0b1229] text-sm font-semibold text-slate-100"
            >
              <span className="truncate">
                Browse 8 Domains ({FEATURE_CATEGORIES.length} Categories)
                {selectedCategory !== 'all'
                  ? ` · ${FEATURE_CATEGORY_MAP.get(selectedCategory)?.name}`
                  : selectedDomainGroup !== 'all'
                  ? ` · ${DOMAIN_SUPER_GROUPS.find((g) => g.id === selectedDomainGroup)?.shortName ?? ''}`
                  : ''}
              </span>
              <ChevronRight
                className={`w-4 h-4 shrink-0 transition-transform ${mobileCatsOpen ? 'rotate-90' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>

          <div className={`${mobileCatsOpen ? 'block' : 'hidden'} lg:block lg:sticky lg:top-20`}>
            <CategorySidebarPanel
              selectedDomainGroup={selectedDomainGroup}
              onSelectDomainGroup={(groupId) => {
                setSelectedDomainGroup(groupId);
                setPage(1);
                if (groupId === 'all') setMobileCatsOpen(false);
              }}
              selectedCategory={selectedCategory}
              onSelectCategory={(cat) => {
                setSelectedCategory(cat);
                setPage(1);
                setMobileCatsOpen(false);
              }}
              categoryCounts={categoryCounts}
              onQuickOpenFeature={(item) =>
                isFeatureRunnable(item) ? onLaunchFeature(item) : setDetailItem(item)
              }
            />
          </div>
        </div>

        {/* Right Feature Matrix: Advanced Filter Bar + Paginated Grid */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-4 min-w-0">
          {/* Advanced Filter & Sort Bar */}
          <div className="rounded-2xl border border-slate-800/85 bg-[#0b1229]/75 p-4 space-y-3">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Feature status filters">
              {STATUS_FILTER_OPTIONS.map((opt) => {
                const active = statusFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setStatusFilter(opt.id);
                      setPage(1);
                    }}
                    className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#00E5FF] bg-[#00E5FF] text-[#050816]'
                        : 'border-slate-800 bg-[#050816]/80 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <div>
                <label htmlFor="fc-input-fmt" className="block text-[11px] text-slate-400 mb-1">
                  Input Format
                </label>
                <select
                  id="fc-input-fmt"
                  value={inputFormat}
                  onChange={(e) => {
                    setInputFormat(e.target.value);
                    setPage(1);
                  }}
                  className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-xs text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                >
                  <option value="all">All Inputs</option>
                  {availableInputFormats.map((fmt) => (
                    <option key={fmt} value={fmt}>
                      {fmt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="fc-output-fmt" className="block text-[11px] text-slate-400 mb-1">
                  Output Format
                </label>
                <select
                  id="fc-output-fmt"
                  value={outputFormat}
                  onChange={(e) => {
                    setOutputFormat(e.target.value);
                    setPage(1);
                  }}
                  className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-xs text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                >
                  <option value="all">All Outputs</option>
                  {availableOutputFormats.map((fmt) => (
                    <option key={fmt} value={fmt}>
                      {fmt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="fc-sort-by" className="block text-[11px] text-slate-400 mb-1">
                  Sort Order
                </label>
                <select
                  id="fc-sort-by"
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as DiscoverySortBy);
                    setPage(1);
                  }}
                  className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-xs text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 pt-1">
              <span className="font-mono tabular-nums">
                Showing {pagedResults.length} of {queryResults.length} matching features
                {selectedCategory !== 'all'
                  ? ` in ${FEATURE_CATEGORY_MAP.get(selectedCategory)?.name}`
                  : selectedDomainGroup !== 'all'
                  ? ` in ${DOMAIN_SUPER_GROUPS.find((g) => g.id === selectedDomainGroup)?.name ?? ''}`
                  : ''}
              </span>

              {(searchQuery ||
                statusFilter !== 'all' ||
                selectedDomainGroup !== 'all' ||
                selectedCategory !== 'all' ||
                inputFormat !== 'all' ||
                outputFormat !== 'all' ||
                activeCollectionId) && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#00E5FF] hover:text-cyan-300"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Reset Filters
                </button>
              )}
            </div>
          </div>

          {/* Results Grid or Helpful Empty State */}
          {pagedResults.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-700 bg-[#0b1229]/60 p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-200">
                No matching features for these filters
              </p>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Try clearing a format/status filter, switching back to All Features, or trying everyday phrases like &ldquo;make PDF smaller&rdquo; or &ldquo;compare two documents&rdquo;.
              </p>
              <ActionButton variant="secondary" size="sm" onClick={handleResetFilters}>
                Show All {FEATURE_REGISTRY.length} Features
              </ActionButton>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {pagedResults.map((res) => (
                <FeatureCard
                  key={res.item.id}
                  item={res.item}
                  isFavorite={favoriteSet.has(res.item.id)}
                  isPinned={pinnedSet.has(res.item.id)}
                  usageCount={personalization.usageCounts[res.item.id] ?? 0}
                  matchedReasons={res.matchedReasons}
                  onToggleFavorite={onToggleFavorite}
                  onTogglePinned={onTogglePinned}
                  onOpenFeature={onLaunchFeature}
                  onInspectDetails={setDetailItem}
                />
              ))}
            </div>
          )}

          {/* Lightweight Android-Safe Pagination */}
          {totalPages > 1 && (
            <nav
              aria-label="Feature directory pages"
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0b1229]/75 px-4 py-3"
            >
              <ActionButton
                variant="secondary"
                size="sm"
                disabled={safePage <= 1}
                icon={<ChevronLeft className="w-4 h-4" />}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </ActionButton>
              <span className="text-xs font-mono tabular-nums text-slate-300">
                Page {safePage} of {totalPages} ({PAGE_SIZE} per page)
              </span>
              <ActionButton
                variant="secondary"
                size="sm"
                disabled={safePage >= totalPages}
                icon={<ChevronRight className="w-4 h-4" />}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </ActionButton>
            </nav>
          )}
        </div>
      </div>

      {/* Feature Info, Kits & Transparent Roadmap Detail Modal */}
      {detailItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="feature-detail-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDetailItem(null);
          }}
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#00E5FF]/35 bg-[#070d22] p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-[#00E5FF] font-medium">
                  {FEATURE_CATEGORY_MAP.get(detailItem.categoryId)?.name} · {detailItem.status}
                </p>
                <h2 id="feature-detail-title" className="text-lg font-bold text-slate-50 mt-0.5">
                  {detailItem.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                aria-label="Close feature details"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-100 hover:bg-slate-800/70"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">{detailItem.description}</p>

            <dl className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-800 bg-[#050816] p-3 text-xs">
              <div>
                <dt className="text-slate-500">Inputs / Outputs</dt>
                <dd className="font-mono text-slate-200 mt-0.5">
                  {detailItem.inputFormats.join(', ')} → {detailItem.outputFormats.join(', ')}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Execution Engine</dt>
                <dd className="font-mono text-slate-200 mt-0.5">{detailItem.requiredEngine}</dd>
              </div>
            </dl>

            {detailItem.launchTarget.kind === 'planned' && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-100 space-y-1">
                <p className="font-semibold">
                  Planned Milestone: {detailItem.launchTarget.milestone}
                </p>
                <p className="text-amber-200/85 leading-relaxed">
                  {detailItem.launchTarget.technicalNote}
                </p>
              </div>
            )}

            {detailItem.helpTips && detailItem.helpTips.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-300">Quick Usage Tips</p>
                <ul className="space-y-1 text-xs text-slate-400 list-disc list-inside">
                  {detailItem.helpTips.map((tip, i) => (
                    <li key={i}>{tip}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Add/Remove from Custom Collections */}
            <div className="space-y-2 pt-1">
              <p className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <FolderPlus className="w-3.5 h-3.5 text-[#00E5FF]" aria-hidden="true" />
                Save to Custom Collections
              </p>
              <div className="flex flex-wrap gap-1.5">
                {personalization.collections.map((col) => {
                  const inCol = col.featureIds.includes(detailItem.id);
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => onToggleInCollection(col.id, detailItem.id)}
                      className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border text-xs font-medium transition-colors ${
                        inCol
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                          : 'border-slate-700 bg-[#050816] text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {inCol && <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />}
                      <span>{col.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Related Tools inside Detail Modal */}
            {detailRelatedTools.length > 0 && (
              <div className="space-y-2 pt-1">
                <p className="text-xs font-semibold text-slate-300">Related Tools</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {detailRelatedTools.map((rel) => {
                    const RelIcon = getFeatureIconComponent(rel.iconKey);
                    return (
                      <button
                        key={rel.id}
                        type="button"
                        onClick={() => setDetailItem(rel)}
                        className="flex items-center gap-2 min-h-[40px] px-2.5 rounded-xl border border-slate-800 bg-[#050816] hover:border-[#00E5FF]/50 text-left text-xs text-slate-200 transition-colors min-w-0"
                      >
                        <RelIcon className="w-3.5 h-3.5 text-[#00E5FF] shrink-0" aria-hidden="true" />
                        <span className="truncate">{rel.shortTitle}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onToggleFavorite(detailItem.id)}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl border border-slate-700 text-xs font-medium text-slate-200 hover:border-amber-400/50"
                >
                  <Star
                    className={`w-3.5 h-3.5 ${
                      favoriteSet.has(detailItem.id) ? 'fill-amber-300 text-amber-300' : ''
                    }`}
                    aria-hidden="true"
                  />
                  <span>{favoriteSet.has(detailItem.id) ? 'Favorited' : 'Favorite'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onTogglePinned(detailItem.id)}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl border border-slate-700 text-xs font-medium text-slate-200 hover:border-violet-400/50"
                >
                  <Pin className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{pinnedSet.has(detailItem.id) ? 'Pinned' : 'Pin'}</span>
                </button>
              </div>

              {isFeatureRunnable(detailItem) ? (
                <ActionButton
                  variant="primary"
                  size="md"
                  onClick={() => {
                    const target = detailItem;
                    setDetailItem(null);
                    onLaunchFeature(target);
                  }}
                >
                  Open Tool Now
                </ActionButton>
              ) : (
                <ActionButton variant="secondary" size="md" onClick={() => setDetailItem(null)}>
                  Close
                </ActionButton>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
