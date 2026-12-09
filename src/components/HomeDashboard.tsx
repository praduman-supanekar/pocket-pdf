import React, { useMemo, useRef } from 'react';
import {
  ArrowRight,
  Clock,
  Compass,
  FilePlus2,
  FolderOpen,
  Layers,
  Lock,
  Search,
  Star,
  Upload,
} from 'lucide-react';
import {
  FEATURE_REGISTRY,
  getFeatureById,
  isFeatureRunnable,
  type FeatureCategoryId,
  type FeatureRegistryItem,
} from '../core/featureRegistry';
import type { PersonalizationState } from '../core/personalization';
import {
  DOMAIN_SUPER_GROUPS,
  getDomainGroupCount,
  POPULAR_USER_TASKS,
  type DomainSuperGroupId,
} from '../core/uxArchitecture';
import type { LoadedPdfFile } from '../types/session';
import { ActiveFileDeck } from './ActiveFileDeck';
import { getFeatureIconComponent } from './featureIcons';
import { ActionButton } from './ui/ActionButton';
import { GlassCard } from './ui/GlassCard';

interface HomeDashboardProps {
  files: LoadedPdfFile[];
  loadingDemo: boolean;
  personalization: PersonalizationState;
  onAddFiles: (fileList: FileList) => void;
  onLoadDemo: (addSecond?: boolean) => void;
  onRemoveFile: (id: string) => void;
  onMoveFile: (index: number, direction: -1 | 1) => void;
  onRequestClearSession: () => void;
  onOpenCommandPalette: () => void;
  onLaunchFeature: (item: FeatureRegistryItem) => void;
  onBrowseDomainGroup: (groupId: DomainSuperGroupId) => void;
  onOpenFeatureCenter: () => void;
  onOpenPipeline: () => void;
  onToggleFavorite: (featureId: string) => void;
}

const LIVE_COUNT = FEATURE_REGISTRY.filter(isFeatureRunnable).length;

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  files,
  loadingDemo,
  personalization,
  onAddFiles,
  onLoadDemo,
  onRemoveFile,
  onMoveFile,
  onRequestClearSession,
  onOpenCommandPalette,
  onLaunchFeature,
  onBrowseDomainGroup,
  onOpenFeatureCenter,
  onOpenPipeline,
  onToggleFavorite,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const categoryCounts = useMemo(() => {
    const counts = {} as Record<FeatureCategoryId, number>;
    for (const item of FEATURE_REGISTRY) {
      counts[item.categoryId] = (counts[item.categoryId] ?? 0) + 1;
    }
    return counts;
  }, []);

  const lastTaskFeature = useMemo(() => {
    if (!personalization.lastTask) return null;
    const item = getFeatureById(personalization.lastTask.featureId);
    return item && isFeatureRunnable(item) ? item : null;
  }, [personalization.lastTask]);

  const recentFeatures = useMemo(() => {
    return personalization.recentIds
      .map((id) => getFeatureById(id))
      .filter((item): item is FeatureRegistryItem => Boolean(item && isFeatureRunnable(item)))
      .slice(0, 6);
  }, [personalization.recentIds]);

  const favoriteFeatures = useMemo(() => {
    return personalization.favorites
      .map((id) => getFeatureById(id))
      .filter((item): item is FeatureRegistryItem => Boolean(item && isFeatureRunnable(item)))
      .slice(0, 6);
  }, [personalization.favorites]);

  const popularTasksResolved = useMemo(() => {
    return POPULAR_USER_TASKS.map((task) => ({
      task,
      feature: getFeatureById(task.featureId),
    })).filter(
      (entry): entry is { task: (typeof POPULAR_USER_TASKS)[number]; feature: FeatureRegistryItem } =>
        Boolean(entry.feature && isFeatureRunnable(entry.feature))
    );
  }, []);

  return (
    <div className="space-y-7 min-w-0">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onAddFiles(e.target.files);
            e.target.value = '';
          }
        }}
        className="sr-only"
        aria-label="Select PDF files from device"
      />

      {/* Intent-First Hero Section */}
      <section aria-label="PocketPDF Home" className="space-y-5">
        <div className="rounded-2xl border border-slate-800/90 vault-dropzone p-5 sm:p-8 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-medium text-[#00E5FF] inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Client-Side Local Vault · {LIVE_COUNT} Offline Tools Ready</span>
              </p>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-slate-50">
                What do you want to do today?
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                Describe a goal in plain English, pick a common task below, or load a PDF to start
                working locally in your browser.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <ActionButton
                variant="primary"
                size="md"
                icon={<Upload className="w-4 h-4" />}
                onClick={() => fileInputRef.current?.click()}
              >
                Select PDF
              </ActionButton>
              <ActionButton
                variant="secondary"
                size="md"
                loading={loadingDemo}
                loadingLabel="Loading Demo..."
                icon={<FilePlus2 className="w-4 h-4 text-[#00E5FF]" />}
                onClick={() => onLoadDemo(false)}
              >
                Load Demo PDF
              </ActionButton>
            </div>
          </div>

          {/* Prominent Intent Search Trigger */}
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="w-full min-h-[52px] px-4 rounded-xl border border-slate-700/90 bg-[#050816]/90 hover:border-[#00E5FF]/60 transition-colors flex items-center justify-between gap-3 text-left group"
          >
            <span className="flex items-center gap-3 min-w-0 text-sm text-slate-300 group-hover:text-slate-100">
              <Search className="w-4.5 h-4.5 text-[#00E5FF] shrink-0" aria-hidden="true" />
              <span className="truncate">
                Try &ldquo;Make PDF smaller&rdquo;, &ldquo;Remove hidden metadata&rdquo;, &ldquo;Compare
                two contracts&rdquo;...
              </span>
            </span>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-mono text-slate-400 shrink-0">
              <kbd className="rounded border border-slate-700 bg-[#0b1229] px-2 py-0.5">Ctrl+K</kbd>
            </span>
          </button>

          {/* Continue Previous Task Row */}
          {lastTaskFeature && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800/80">
              <div className="flex items-center gap-2.5 min-w-0 text-xs sm:text-sm text-slate-300">
                <Clock className="w-4 h-4 text-[#00E5FF] shrink-0" aria-hidden="true" />
                <span className="text-slate-400">Continue previous task:</span>
                <span className="font-semibold text-slate-100 truncate">
                  {lastTaskFeature.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onLaunchFeature(lastTaskFeature)}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/18 transition-colors shrink-0"
              >
                <span>Resume</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* Active File Deck (Shown immediately when PDFs are loaded on Home) */}
        {files.length > 0 && (
          <ActiveFileDeck
            files={files}
            multiFile={true}
            loadingDemo={loadingDemo}
            onAddFiles={onAddFiles}
            onLoadDemo={onLoadDemo}
            onRemoveFile={onRemoveFile}
            onMoveFile={onMoveFile}
            onRequestClearSession={onRequestClearSession}
          />
        )}
      </section>

      {/* Popular Tasks (User-Intent First Grid) */}
      <section aria-label="Popular PDF Tasks" className="space-y-3.5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-50">Popular Tasks</h2>
            <p className="text-xs sm:text-sm text-slate-400">
              Everyday goals — no technical PDF terms required
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenFeatureCenter}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/10 transition-colors shrink-0"
          >
            <span>Browse all {LIVE_COUNT} tools</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
          {popularTasksResolved.map(({ task, feature }) => {
            const Icon = getFeatureIconComponent(task.iconKey);
            return (
              <button
                key={task.id}
                type="button"
                onClick={() => onLaunchFeature(feature)}
                className="group rounded-2xl border border-slate-800/90 bg-[#0b1229]/80 hover:border-[#00E5FF]/55 hover:bg-[#0b1229] p-4 text-left transition-colors flex flex-col justify-between gap-3 min-h-[124px]"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/80 bg-[#050816] text-[#00E5FF] group-hover:border-[#00E5FF]/45 transition-colors shrink-0">
                    <Icon className="w-4.5 h-4.5" aria-hidden="true" />
                  </span>
                  <ArrowRight
                    className="w-4 h-4 text-slate-500 group-hover:text-[#00E5FF] transition-colors shrink-0 mt-1"
                    aria-hidden="true"
                  />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-slate-100 group-hover:text-white leading-snug">
                    {task.intentTitle}
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                    {task.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recently Used & Favorites (Personalized Quick Access) */}
      {(recentFeatures.length > 0 || favoriteFeatures.length > 0) && (
        <section
          aria-label="Recent and Favorite Tools"
          className="grid grid-cols-1 lg:grid-cols-2 gap-4"
        >
          {/* Recently Used */}
          <GlassCard padding="sm" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-100 inline-flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#00E5FF]" aria-hidden="true" />
                <span>Recently Used</span>
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {recentFeatures.length}
              </span>
            </div>

            {recentFeatures.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">
                Tools you open will appear here for one-tap return.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {recentFeatures.map((item) => {
                  const Icon = getFeatureIconComponent(item.iconKey);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onLaunchFeature(item)}
                      className="flex items-center gap-2.5 min-h-[44px] px-3 rounded-xl border border-slate-800 bg-[#050816]/80 hover:border-[#00E5FF]/50 text-left transition-colors min-w-0"
                    >
                      <Icon className="w-4 h-4 text-[#00E5FF] shrink-0" aria-hidden="true" />
                      <span className="text-xs font-medium text-slate-200 truncate">
                        {item.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </GlassCard>

          {/* Favorites */}
          <GlassCard padding="sm" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-100 inline-flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-400" aria-hidden="true" />
                <span>Favorites</span>
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {favoriteFeatures.length}
              </span>
            </div>

            {favoriteFeatures.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">
                Star any tool in the Feature Center or Workspace to pin it here.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {favoriteFeatures.map((item) => {
                  const Icon = getFeatureIconComponent(item.iconKey);
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-1.5 min-h-[44px] pl-3 pr-1.5 rounded-xl border border-slate-800 bg-[#050816]/80 hover:border-slate-700 transition-colors min-w-0"
                    >
                      <button
                        type="button"
                        onClick={() => onLaunchFeature(item)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left py-2"
                      >
                        <Icon className="w-4 h-4 text-[#00E5FF] shrink-0" aria-hidden="true" />
                        <span className="text-xs font-medium text-slate-200 truncate">
                          {item.name}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(item.id)}
                        aria-label={`Remove ${item.name} from favorites`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-amber-400 hover:bg-slate-800/70 shrink-0"
                      >
                        <Star className="w-3.5 h-3.5 fill-amber-400" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </GlassCard>
        </section>
      )}

      {/* Browse by 8 Domain Super-Groups (Scalable Level-2 IA) */}
      <section aria-label="Browse Tool Domains" className="space-y-3.5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-slate-50">Browse by Domain</h2>
            <p className="text-xs sm:text-sm text-slate-400">
              All 35 PDF categories organized into 8 clean workspaces
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenPipeline}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl border border-slate-700/80 bg-[#0b1229]/80 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/50 transition-colors"
          >
            <Layers className="w-3.5 h-3.5 text-violet-400" aria-hidden="true" />
            <span>Open Batch Pipeline Studio</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {DOMAIN_SUPER_GROUPS.map((group) => {
            const Icon = getFeatureIconComponent(group.iconKey);
            const count = getDomainGroupCount(group, categoryCounts);
            return (
              <button
                key={group.id}
                type="button"
                onClick={() => onBrowseDomainGroup(group.id)}
                className="group rounded-2xl border border-slate-800/90 bg-[#0b1229]/75 hover:border-[#00E5FF]/50 p-4 text-left transition-colors flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-[#050816] text-[#00E5FF]">
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    {count} tools
                  </span>
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-slate-100 group-hover:text-[#00E5FF] transition-colors">
                    {group.name}
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                    {group.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Honest Local Processing Footer Strip */}
      <GlassCard padding="sm" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <FolderOpen className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
          <div className="text-xs text-slate-300 leading-relaxed">
            <span className="font-semibold text-slate-100">Privacy-First Local Architecture:</span>{' '}
            Every tool runs directly inside your browser using local JavaScript &amp; WebAssembly
            engines. Your original device files are never uploaded or overwritten.
          </div>
        </div>
        <ActionButton
          variant="secondary"
          size="sm"
          icon={<Compass className="w-3.5 h-3.5 text-[#00E5FF]" />}
          onClick={onOpenFeatureCenter}
          className="shrink-0"
        >
          Open Feature Center
        </ActionButton>
      </GlassCard>
    </div>
  );
};
