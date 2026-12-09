import React from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FlaskConical,
  FolderPlus,
  Info,
  Pin,
  Star,
} from 'lucide-react';
import {
  FEATURE_CATEGORY_MAP,
  isFeatureRunnable,
  type FeatureRegistryItem,
  type FeatureStatus,
} from '../core/featureRegistry';
import { getFeatureIconComponent } from './featureIcons';

interface FeatureCardProps {
  item: FeatureRegistryItem;
  isFavorite: boolean;
  isPinned: boolean;
  usageCount: number;
  matchedReasons?: string[];
  onToggleFavorite: (id: string) => void;
  onTogglePinned: (id: string) => void;
  onOpenFeature: (item: FeatureRegistryItem) => void;
  onInspectDetails: (item: FeatureRegistryItem) => void;
}

const STATUS_META: Record<
  FeatureStatus,
  { label: string; textClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  AVAILABLE: {
    label: 'Available',
    textClass: 'text-emerald-400',
    Icon: CheckCircle2,
  },
  BETA: {
    label: 'Beta',
    textClass: 'text-[#00E5FF]',
    Icon: FlaskConical,
  },
  EXPERIMENTAL: {
    label: 'Experimental',
    textClass: 'text-amber-300',
    Icon: AlertTriangle,
  },
  COMING_SOON: {
    label: 'Coming Soon',
    textClass: 'text-slate-400',
    Icon: Clock,
  },
  UNAVAILABLE: {
    label: 'Unavailable',
    textClass: 'text-rose-400',
    Icon: AlertTriangle,
  },
};

export const FeatureCard: React.FC<FeatureCardProps> = ({
  item,
  isFavorite,
  isPinned,
  usageCount,
  matchedReasons = [],
  onToggleFavorite,
  onTogglePinned,
  onOpenFeature,
  onInspectDetails,
}) => {
  const Icon = getFeatureIconComponent(item.iconKey);
  const category = FEATURE_CATEGORY_MAP.get(item.categoryId);
  const runnable = isFeatureRunnable(item);
  const statusInfo = STATUS_META[item.status];
  const StatusIcon = statusInfo.Icon;

  const formatPair = `${item.inputFormats.slice(0, 2).join('/')} → ${item.outputFormats.slice(0, 2).join('/')}`;

  return (
    <article
      className="flex flex-col justify-between rounded-2xl border border-slate-800/85 bg-[#0b1229]/82 p-4 transition-colors hover:border-[#00E5FF]/40"
      data-feature-id={item.id}
    >
      <div className="space-y-3">
        {/* Top Row: Icon + Unboxed Category/Status Metadata + Favorite/Pin Actions */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                runnable
                  ? 'border-[#00E5FF]/30 bg-[#050816] text-[#00E5FF]'
                  : 'border-slate-700/80 bg-[#050816]/70 text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs text-slate-400 truncate">
                {category?.name ?? 'PDF Utilities'}
              </p>
              <p className={`inline-flex items-center gap-1 text-xs font-medium ${statusInfo.textClass}`}>
                <StatusIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{statusInfo.label}</span>
                {usageCount > 0 && (
                  <span className="text-slate-500 font-mono tabular-nums ml-1">
                    · {usageCount}×
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onTogglePinned(item.id)}
              aria-label={`${isPinned ? 'Unpin' : 'Pin'} ${item.name}`}
              aria-pressed={isPinned}
              title={isPinned ? 'Pinned to Quick Bar' : 'Pin to Quick Bar'}
              className={`min-h-[40px] min-w-[36px] flex items-center justify-center rounded-lg transition-colors ${
                isPinned
                  ? 'text-violet-300 bg-violet-500/15'
                  : 'text-slate-500 hover:text-slate-200 hover:bg-slate-800/70'
              }`}
            >
              <Pin className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onToggleFavorite(item.id)}
              aria-label={`${isFavorite ? 'Remove favorite' : 'Favorite'} ${item.name}`}
              aria-pressed={isFavorite}
              title={isFavorite ? 'Saved to Favorites' : 'Save to Favorites'}
              className={`min-h-[40px] min-w-[36px] flex items-center justify-center rounded-lg transition-colors ${
                isFavorite
                  ? 'text-amber-300 bg-amber-500/12'
                  : 'text-slate-500 hover:text-amber-300 hover:bg-slate-800/70'
              }`}
            >
              <Star
                className={`w-4 h-4 ${isFavorite ? 'fill-amber-300' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        {/* Title & 2-Line Clamped Description */}
        <div className="space-y-1">
          <h3 className="text-sm sm:text-base font-semibold text-slate-50 leading-snug line-clamp-1">
            {item.name}
          </h3>
          <p className="text-xs sm:text-[13px] text-slate-400 leading-relaxed line-clamp-2 min-h-[38px]">
            {item.description}
          </p>
        </div>

        {/* Unboxed Format & Match Hint Line */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono tabular-nums text-slate-400 pt-0.5">
          <span>{formatPair}</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span>
            {item.processingMode === 'planned' ? 'Planned Local' : '100% Local'}
          </span>
          {matchedReasons.length > 0 && (
            <>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="text-cyan-300 truncate max-w-[165px]">{matchedReasons[0]}</span>
            </>
          )}
        </div>
      </div>

      {/* Footer Action Row */}
      <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onInspectDetails(item)}
          aria-label={`Details and kits for ${item.name}`}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 rounded-xl text-xs font-medium text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors whitespace-nowrap"
        >
          {runnable ? (
            <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Info className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>{runnable ? 'Info & Kits' : 'Roadmap Spec'}</span>
        </button>

        {runnable ? (
          <button
            type="button"
            onClick={() => onOpenFeature(item)}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-[#00E5FF] text-[#050816] text-xs font-semibold hover:bg-cyan-300 transition-colors whitespace-nowrap shrink-0"
          >
            <span>Open Tool</span>
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        ) : (
          <span
            aria-disabled="true"
            className="inline-flex items-center justify-center min-h-[40px] px-3.5 rounded-xl border border-slate-700/80 bg-[#050816]/65 text-xs font-medium text-slate-500 whitespace-nowrap shrink-0"
          >
            Not Yet Built
          </span>
        )}
      </div>
    </article>
  );
};
