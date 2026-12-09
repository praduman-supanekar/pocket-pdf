import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Layers } from 'lucide-react';
import {
  FEATURE_CATEGORIES,
  FEATURE_CATEGORY_MAP,
  FEATURE_REGISTRY,
  type FeatureCategoryId,
  type FeatureRegistryItem,
} from '../core/featureRegistry';
import {
  DOMAIN_SUPER_GROUPS,
  getDomainGroupCount,
  getDomainGroupForCategory,
  type DomainSuperGroupId,
} from '../core/uxArchitecture';
import { getFeatureIconComponent } from './featureIcons';

interface CategorySidebarPanelProps {
  selectedDomainGroup: DomainSuperGroupId | 'all';
  onSelectDomainGroup: (groupId: DomainSuperGroupId | 'all') => void;
  selectedCategory: FeatureCategoryId | 'all';
  onSelectCategory: (cat: FeatureCategoryId | 'all') => void;
  categoryCounts: Record<FeatureCategoryId, number>;
  onQuickOpenFeature: (item: FeatureRegistryItem) => void;
}

export const CategorySidebarPanel: React.FC<CategorySidebarPanelProps> = ({
  selectedDomainGroup,
  onSelectDomainGroup,
  selectedCategory,
  onSelectCategory,
  categoryCounts,
  onQuickOpenFeature,
}) => {
  const [expandedGroups, setExpandedGroups] = useState<Set<DomainSuperGroupId>>(
    () => new Set<DomainSuperGroupId>(['essentials-pages'])
  );

  // Automatically expand the active domain group when user navigates from Home or selects a category
  useEffect(() => {
    if (selectedDomainGroup !== 'all') {
      setExpandedGroups((prev) => new Set(prev).add(selectedDomainGroup));
    } else if (selectedCategory !== 'all') {
      const grp = getDomainGroupForCategory(selectedCategory);
      if (grp) {
        setExpandedGroups((prev) => new Set(prev).add(grp.id));
      }
    }
  }, [selectedDomainGroup, selectedCategory]);

  const toggleGroup = (id: DomainSuperGroupId) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <aside
      aria-label="Hierarchical Domain Directory"
      className="rounded-2xl border border-slate-800/85 bg-[#0b1229]/75 p-4 space-y-3"
    >
      <div>
        <h2 className="text-sm font-semibold text-slate-100">
          8 Domains · {FEATURE_CATEGORIES.length} Categories
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Drill down by domain or open a specific category
        </p>
      </div>

      {/* Reset All Row */}
      <button
        type="button"
        onClick={() => {
          onSelectDomainGroup('all');
          onSelectCategory('all');
        }}
        aria-pressed={selectedDomainGroup === 'all' && selectedCategory === 'all'}
        className={`w-full flex items-center justify-between gap-2 min-h-[42px] px-3 rounded-xl text-xs font-semibold transition-colors ${
          selectedDomainGroup === 'all' && selectedCategory === 'all'
            ? 'bg-[#00E5FF] text-[#050816]'
            : 'bg-[#050816]/85 text-slate-200 border border-slate-800 hover:border-slate-700'
        }`}
      >
        <span className="inline-flex items-center gap-2">
          <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>All Tools &amp; Domains</span>
        </span>
        <span className="font-mono tabular-nums">{FEATURE_REGISTRY.length}</span>
      </button>

      {/* Level-2 Super-Groups → Level-3 Categories Tree */}
      <div className="max-h-[580px] overflow-y-auto pr-1 space-y-2">
        {DOMAIN_SUPER_GROUPS.map((group) => {
          const GroupIcon = getFeatureIconComponent(group.iconKey);
          const groupTotal = getDomainGroupCount(group, categoryCounts);
          const isGroupSelected = selectedDomainGroup === group.id && selectedCategory === 'all';
          const isExpanded = expandedGroups.has(group.id);

          return (
            <div
              key={group.id}
              className={`rounded-xl border transition-colors ${
                isGroupSelected
                  ? 'border-[#00E5FF]/55 bg-[#00E5FF]/8'
                  : 'border-slate-800/80 bg-[#050816]/65'
              }`}
            >
              <div className="flex items-center gap-1 p-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onSelectDomainGroup(group.id);
                    onSelectCategory('all');
                    setExpandedGroups((prev) => new Set(prev).add(group.id));
                  }}
                  aria-pressed={isGroupSelected}
                  className="flex-1 flex items-center gap-2.5 min-w-0 min-h-[40px] px-2 py-1.5 text-left rounded-lg hover:bg-slate-800/45 transition-colors"
                >
                  <GroupIcon
                    className={`w-4 h-4 shrink-0 ${
                      isGroupSelected ? 'text-[#00E5FF]' : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span
                    className={`text-xs font-semibold truncate flex-1 ${
                      isGroupSelected ? 'text-[#00E5FF]' : 'text-slate-200'
                    }`}
                  >
                    {group.name}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                    {groupTotal}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  aria-expanded={isExpanded}
                  aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${group.name} categories`}
                  className="min-h-[38px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 transition-colors shrink-0"
                >
                  {isExpanded ? (
                    <ChevronDown className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              {isExpanded && (
                <div className="px-2 pb-2 pt-1 border-t border-slate-800/75 space-y-1">
                  {group.categoryIds.map((catId) => {
                    const cat = FEATURE_CATEGORY_MAP.get(catId);
                    if (!cat) return null;
                    const count = categoryCounts[catId] ?? 0;
                    const isCatSelected = selectedCategory === catId;
                    const topFeature =
                      count === 1
                        ? FEATURE_REGISTRY.find((f) => f.categoryId === catId)
                        : undefined;

                    return (
                      <div key={catId} className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectDomainGroup(group.id);
                            onSelectCategory(catId);
                          }}
                          aria-pressed={isCatSelected}
                          className={`flex-1 flex items-center justify-between gap-2 min-h-[36px] px-2.5 rounded-lg text-left text-xs transition-colors min-w-0 ${
                            isCatSelected
                              ? 'bg-[#00E5FF]/15 text-[#00E5FF] font-semibold'
                              : 'text-slate-300 hover:bg-slate-800/50 hover:text-slate-100'
                          }`}
                        >
                          <span className="truncate">{cat.name}</span>
                          <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                            {count}
                          </span>
                        </button>
                        {topFeature && (
                          <button
                            type="button"
                            onClick={() => onQuickOpenFeature(topFeature)}
                            title={`Open ${topFeature.name}`}
                            className="min-h-[34px] px-2 rounded-lg text-[10px] font-medium text-slate-400 hover:text-[#00E5FF] hover:bg-slate-800/60 transition-colors shrink-0"
                          >
                            Open
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
};
