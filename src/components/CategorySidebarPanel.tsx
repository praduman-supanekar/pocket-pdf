import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Layers } from 'lucide-react';
import {
  FEATURE_CATEGORIES,
  FEATURE_REGISTRY,
  type FeatureCategoryId,
  type FeatureRegistryItem,
} from '../core/featureRegistry';
import { getFeatureIconComponent } from './featureIcons';

interface CategorySidebarPanelProps {
  selectedCategory: FeatureCategoryId | 'all';
  onSelectCategory: (cat: FeatureCategoryId | 'all') => void;
  categoryCounts: Record<FeatureCategoryId, number>;
  onQuickOpenFeature: (item: FeatureRegistryItem) => void;
}

export const CategorySidebarPanel: React.FC<CategorySidebarPanelProps> = ({
  selectedCategory,
  onSelectCategory,
  categoryCounts,
  onQuickOpenFeature,
}) => {
  const [expandedIds, setExpandedIds] = useState<Set<FeatureCategoryId>>(new Set());
  const [showAllDomains, setShowAllDomains] = useState(false);

  const visibleCategories = showAllDomains
    ? FEATURE_CATEGORIES
    : FEATURE_CATEGORIES.filter((c) => (categoryCounts[c.id] ?? 0) > 0);

  const toggleExpand = (id: FeatureCategoryId) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <aside
      aria-label="Category Directory"
      className="rounded-2xl border border-slate-800/85 bg-[#0b1229]/75 p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">Domains ({FEATURE_CATEGORIES.length})</h2>
          <p className="text-xs text-slate-400">Expandable feature taxonomy</p>
        </div>
        <button
          type="button"
          onClick={() => setShowAllDomains((prev) => !prev)}
          className="min-h-[36px] px-2.5 rounded-lg border border-slate-700/80 bg-[#050816] text-[11px] font-medium text-slate-300 hover:border-[#00E5FF]/50 hover:text-slate-100 transition-colors whitespace-nowrap"
        >
          {showAllDomains ? 'Active Only' : `All ${FEATURE_CATEGORIES.length}`}
        </button>
      </div>

      {/* All Domains Reset Row */}
      <button
        type="button"
        onClick={() => onSelectCategory('all')}
        aria-pressed={selectedCategory === 'all'}
        className={`w-full flex items-center justify-between gap-2 min-h-[42px] px-3 rounded-xl text-xs font-semibold transition-colors ${
          selectedCategory === 'all'
            ? 'bg-[#00E5FF] text-[#050816]'
            : 'bg-[#050816]/80 text-slate-200 border border-slate-800 hover:border-slate-700'
        }`}
      >
        <span className="inline-flex items-center gap-2">
          <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>All Categories</span>
        </span>
        <span className="font-mono tabular-nums">{FEATURE_REGISTRY.length}</span>
      </button>

      {/* Expandable Domain Tree */}
      <div className="max-h-[540px] overflow-y-auto pr-1 space-y-1.5">
        {visibleCategories.map((cat) => {
          const Icon = getFeatureIconComponent(cat.iconKey);
          const count = categoryCounts[cat.id] ?? 0;
          const isSelected = selectedCategory === cat.id;
          const isExpanded = expandedIds.has(cat.id);
          const catFeatures = isExpanded
            ? FEATURE_REGISTRY.filter((f) => f.categoryId === cat.id)
            : [];

          return (
            <div
              key={cat.id}
              className={`rounded-xl border transition-colors ${
                isSelected
                  ? 'border-[#00E5FF]/50 bg-[#00E5FF]/8'
                  : 'border-slate-800/75 bg-[#050816]/60'
              }`}
            >
              <div className="flex items-center gap-1 p-1.5">
                <button
                  type="button"
                  onClick={() => onSelectCategory(cat.id)}
                  aria-pressed={isSelected}
                  className="flex-1 flex items-start gap-2.5 min-w-0 min-h-[40px] p-1.5 text-left rounded-lg hover:bg-slate-800/40 transition-colors"
                >
                  <Icon
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      isSelected ? 'text-[#00E5FF]' : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-semibold truncate ${
                          isSelected ? 'text-[#00E5FF]' : 'text-slate-200'
                        }`}
                      >
                        {cat.name}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                        {count}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                      {cat.description}
                    </p>
                  </div>
                </button>

                {count > 0 && (
                  <button
                    type="button"
                    onClick={() => toggleExpand(cat.id)}
                    aria-expanded={isExpanded}
                    aria-label={`${isExpanded ? 'Collapse' : 'Expand'} tools in ${cat.name}`}
                    className="min-h-[38px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 transition-colors shrink-0"
                  >
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                )}
              </div>

              {isExpanded && catFeatures.length > 0 && (
                <div className="px-2.5 pb-2 pt-1 border-t border-slate-800/70 space-y-1">
                  {catFeatures.map((feat) => (
                    <button
                      key={feat.id}
                      type="button"
                      onClick={() => onQuickOpenFeature(feat)}
                      className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left text-xs text-slate-300 hover:text-[#00E5FF] hover:bg-slate-800/50 transition-colors"
                    >
                      <span className="truncate">{feat.name}</span>
                      <span className="text-[10px] font-mono text-slate-500 shrink-0">
                        {feat.status === 'COMING_SOON' ? 'Soon' : 'Open'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
};
