import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Compass,
  FileSearch,
  Home,
  Keyboard,
  Layers,
  Lock,
  Menu,
  Search,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { FEATURE_REGISTRY, isFeatureRunnable } from '../core/featureRegistry';
import type { UiPreferences } from '../core/personalization';
import { formatBytes } from '../core/privacyProof';
import type { NavSection } from '../types/session';
import { PWAInstallButton } from './PWAInstallButton';

interface LayoutShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onOpenCommandPalette: () => void;
  loadedFileCount: number;
  loadedTotalBytes: number;
  receiptCount: number;
  preferences: UiPreferences;
  onUpdatePreferences: (patch: Partial<UiPreferences>) => void;
  onRequestPanicWipe: () => void;
  children: React.ReactNode;
}

const DESKTOP_NAV: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'studio', label: 'Home & Studio', icon: Home },
  { id: 'features', label: 'Feature Center', icon: Compass },
  { id: 'pipeline', label: 'Batch Pipeline', icon: Layers },
  { id: 'reader', label: 'PDF Reader', icon: BookOpen },
  { id: 'metadata', label: 'Metadata Audit', icon: FileSearch },
  { id: 'receipts', label: 'Privacy Receipts', icon: ShieldCheck },
];

const MOBILE_PRIMARY_NAV: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'studio', label: 'Home', icon: Home },
  { id: 'features', label: 'Features', icon: Compass },
  { id: 'pipeline', label: 'Pipeline', icon: Layers },
  { id: 'receipts', label: 'Receipts', icon: ShieldCheck },
];

const LIVE_FEATURE_COUNT = FEATURE_REGISTRY.filter(isFeatureRunnable).length;

export const LayoutShell: React.FC<LayoutShellProps> = ({
  activeSection,
  onSelectSection,
  onOpenCommandPalette,
  loadedFileCount,
  loadedTotalBytes,
  receiptCount,
  preferences,
  onUpdatePreferences,
  onRequestPanicWipe,
  children,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  const handleDrawerNav = (section: NavSection) => {
    onSelectSection(section);
    setDrawerOpen(false);
  };

  const hasSessionData = loadedFileCount > 0 || receiptCount > 0;

  return (
    <div
      className={`vault-backdrop min-h-dvh flex flex-col text-slate-100 relative overflow-x-clip ${
        preferences.reducedMotion ? 'reduced-motion' : ''
      } ${preferences.compactDensity ? 'compact-density' : ''}`}
    >
      <div className="vault-grid-layer" aria-hidden="true" />

      <a
        href="#pocketpdf-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-[#00E5FF] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#050816]"
      >
        Skip to main workspace
      </a>

      {/* Clean 3-Zone Top Header Bar */}
      <header className="glass-bar sticky top-0 z-30 border-b">
        <div className="mx-auto max-w-[1440px] px-3 sm:px-6 h-16 flex items-center justify-between gap-2.5 sm:gap-4">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => onSelectSection('studio')}
            className="flex items-center gap-2.5 min-h-[44px] text-left shrink-0 rounded-xl pr-1"
            aria-label="PocketPDF Home"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#00E5FF]/40 bg-[#0b1229] text-[#00E5FF]">
              <Shield className="w-4.5 h-4.5" aria-hidden="true" />
            </span>
            <span className="leading-tight">
              <span className="block text-base font-bold tracking-tight text-slate-50 font-['Outfit']">
                PocketPDF
              </span>
              <span className="hidden sm:block text-[11px] font-medium text-slate-400">
                Offline Local Vault
              </span>
            </span>
          </button>

          {/* Zone 2: Unified Primary Universal Search Trigger */}
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Open Universal Search (Ctrl+K)"
            className="flex-1 min-w-0 max-w-xl min-h-[44px] px-3 sm:px-3.5 rounded-xl border border-slate-700/90 bg-[#0b1229]/90 hover:border-[#00E5FF]/55 transition-colors flex items-center justify-between gap-2 sm:gap-3 text-left group"
          >
            <span className="flex items-center gap-2 min-w-0 text-sm text-slate-400 group-hover:text-slate-200 transition-colors">
              <Search className="w-4 h-4 text-[#00E5FF] shrink-0" aria-hidden="true" />
              <span className="truncate">
                <span className="hidden sm:inline">
                  Search {LIVE_FEATURE_COUNT} tools or describe what you need...
                </span>
                <span className="sm:hidden">Search tools...</span>
              </span>
            </span>
            <kbd className="hidden md:inline-flex items-center rounded-md border border-slate-700 bg-[#050816] px-2 py-0.5 text-[11px] font-mono text-slate-400 shrink-0">
              Ctrl+K
            </kbd>
          </button>

          {/* Zone 3: Context Controls (No destructive Panic Wipe beside search!) */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open Workspaces, Privacy and Settings"
              aria-expanded={drawerOpen}
              className="inline-flex items-center gap-2 min-h-[44px] px-3 rounded-xl border border-slate-700/85 bg-[#0b1229]/90 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/50 hover:text-slate-50 transition-colors"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#00E5FF]" aria-hidden="true" />
              <span className="hidden lg:inline">Vault &amp; Menu</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Layout: Desktop Sidebar + Fluid Workspace */}
      <div className="relative z-10 flex-1 mx-auto w-full max-w-[1440px] flex min-w-0">
        {/* Desktop Persistent Navigation Rail */}
        <aside
          aria-label="Primary Workspace Navigation"
          className="hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-slate-800/75 px-4 py-6 justify-between gap-6"
        >
          <div className="space-y-6">
            <nav aria-label="Desktop sections" className="space-y-1">
              {DESKTOP_NAV.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectSection(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full flex items-center justify-between gap-3 min-h-[44px] px-3.5 rounded-xl text-sm font-medium transition-colors ${
                      active
                        ? 'bg-[#00E5FF]/12 text-[#00E5FF] border border-[#00E5FF]/40'
                        : 'text-slate-300 border border-transparent hover:bg-slate-900/75 hover:text-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === 'features' && (
                      <span className="text-[11px] font-mono tabular-nums text-slate-400">
                        {LIVE_FEATURE_COUNT}
                      </span>
                    )}
                    {item.id === 'receipts' && receiptCount > 0 && (
                      <span className="text-[11px] font-mono tabular-nums text-emerald-400">
                        {receiptCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Compact Session Summary (Clean Key-Value, Zero Pill Clutter) */}
            <div className="rounded-2xl border border-slate-800/80 bg-[#0b1229]/75 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs font-medium text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span>Local Session</span>
                </span>
                <span className="text-[11px] text-emerald-400">Client-Side</span>
              </div>
              <dl className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-400">Loaded PDFs</dt>
                  <dd className="font-mono tabular-nums text-slate-100">{loadedFileCount}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-400">Session Buffers</dt>
                  <dd className="font-mono tabular-nums text-slate-100">
                    {formatBytes(loadedTotalBytes)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-400">Integrity Receipts</dt>
                  <dd className="font-mono tabular-nums text-emerald-400">{receiptCount}</dd>
                </div>
              </dl>
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-700/80 bg-[#050816]/85 text-xs font-medium text-slate-300 hover:border-[#00E5FF]/50 hover:text-slate-100 transition-colors"
              >
                Vault Controls &amp; Settings
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800/75 text-xs text-slate-500 space-y-1">
            <p className="font-medium text-slate-400">PocketPDF v5.3.0</p>
            <p>Offline-first PDF productivity. No cloud upload APIs.</p>
          </div>
        </aside>

        {/* Fluid Main Workspace */}
        <main
          id="pocketpdf-main"
          className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 lg:pb-12"
        >
          {children}
        </main>
      </div>

      {/* Grouped Workspaces, Privacy & Settings Drawer (Mobile + Desktop) */}
      {drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Workspaces, Privacy and Settings"
          className="fixed inset-0 z-40 bg-[#050816]/80 backdrop-blur-sm flex items-end lg:items-stretch lg:justify-end"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="w-full lg:max-w-md rounded-t-2xl lg:rounded-none lg:rounded-l-2xl glass-card-elevated border-t lg:border-t-0 lg:border-l border-slate-700/85 p-5 sm:p-6 space-y-5 max-h-[88vh] lg:max-h-none overflow-y-auto pb-8"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-800">
              <div>
                <h2 className="text-base font-semibold text-slate-50">
                  Workspaces, Privacy &amp; Settings
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Secondary views, display preferences, and session controls
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close drawer"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Group 1: Document Workspace */}
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Document Workspace
              </h3>
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => handleDrawerNav('reader')}
                  className={`w-full flex items-center justify-between min-h-[48px] px-3.5 rounded-xl border text-left transition-colors ${
                    activeSection === 'reader'
                      ? 'border-[#00E5FF]/55 bg-[#00E5FF]/12 text-[#00E5FF]'
                      : 'border-slate-800 bg-[#050816]/85 text-slate-200 hover:border-slate-700'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <BookOpen className="w-4.5 h-4.5 text-[#00E5FF]" aria-hidden="true" />
                    <span>
                      <span className="block text-sm font-medium">Offline PDF Reader</span>
                      <span className="block text-xs text-slate-400">
                        Zoom, search text, and dark-invert reading
                      </span>
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDrawerNav('metadata')}
                  className={`w-full flex items-center justify-between min-h-[48px] px-3.5 rounded-xl border text-left transition-colors ${
                    activeSection === 'metadata'
                      ? 'border-[#00E5FF]/55 bg-[#00E5FF]/12 text-[#00E5FF]'
                      : 'border-slate-800 bg-[#050816]/85 text-slate-200 hover:border-slate-700'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <FileSearch className="w-4.5 h-4.5 text-[#00E5FF]" aria-hidden="true" />
                    <span>
                      <span className="block text-sm font-medium">Metadata &amp; Forensics Inspector</span>
                      <span className="block text-xs text-slate-400">
                        Inspect /Info, author, producer, and page specs
                      </span>
                    </span>
                  </span>
                </button>
              </div>
            </section>

            {/* Group 2: Navigation & Discovery */}
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Navigation &amp; Discovery
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenCommandPalette();
                  }}
                  className="flex items-center gap-2.5 min-h-[46px] px-3.5 rounded-xl border border-slate-800 bg-[#050816]/85 text-sm font-medium text-slate-200 hover:border-[#00E5FF]/50 transition-colors text-left"
                >
                  <Search className="w-4 h-4 text-[#00E5FF] shrink-0" aria-hidden="true" />
                  <span>Universal Search</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDrawerNav('features')}
                  className="flex items-center gap-2.5 min-h-[46px] px-3.5 rounded-xl border border-slate-800 bg-[#050816]/85 text-sm font-medium text-slate-200 hover:border-[#00E5FF]/50 transition-colors text-left"
                >
                  <Compass className="w-4 h-4 text-[#00E5FF] shrink-0" aria-hidden="true" />
                  <span>Feature Center ({LIVE_FEATURE_COUNT})</span>
                </button>
              </div>
            </section>

            {/* Group 3: App Preferences & Keyboard Shortcuts */}
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Preferences &amp; Accessibility
              </h3>
              <div className="rounded-xl border border-slate-800 bg-[#050816]/85 divide-y divide-slate-800/80">
                <div className="flex items-center justify-between gap-3 px-3.5 py-3 min-h-[48px]">
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-slate-200">Reduced Motion</span>
                    <span className="block text-xs text-slate-400">
                      Minimize animations and smooth scrolling
                    </span>
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={preferences.reducedMotion}
                    aria-label="Toggle Reduced Motion"
                    onClick={() =>
                      onUpdatePreferences({ reducedMotion: !preferences.reducedMotion })
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                      preferences.reducedMotion
                        ? 'border-[#00E5FF]/60 bg-[#00E5FF]/25'
                        : 'border-slate-700 bg-slate-900'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full transition-transform ${
                        preferences.reducedMotion
                          ? 'translate-x-5.5 bg-[#00E5FF]'
                          : 'translate-x-1 bg-slate-400'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 px-3.5 py-3 min-h-[48px]">
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-slate-200">Compact Density</span>
                    <span className="block text-xs text-slate-400">
                      Tighter vertical spacing for power workflows
                    </span>
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={preferences.compactDensity}
                    aria-label="Toggle Compact Density"
                    onClick={() =>
                      onUpdatePreferences({ compactDensity: !preferences.compactDensity })
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                      preferences.compactDensity
                        ? 'border-[#00E5FF]/60 bg-[#00E5FF]/25'
                        : 'border-slate-700 bg-slate-900'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full transition-transform ${
                        preferences.compactDensity
                          ? 'translate-x-5.5 bg-[#00E5FF]'
                          : 'translate-x-1 bg-slate-400'
                      }`}
                    />
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800/90 bg-[#050816]/70 p-3 space-y-1.5 text-xs text-slate-400">
                <div className="flex items-center gap-1.5 font-medium text-slate-300">
                  <Keyboard className="w-3.5 h-3.5 text-[#00E5FF]" aria-hidden="true" />
                  <span>Keyboard Shortcuts</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Open Universal Search</span>
                  <kbd className="rounded border border-slate-700 bg-[#0b1229] px-1.5 py-0.5 font-mono text-[11px] text-slate-200">
                    Ctrl+K
                  </kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span>Navigate Search Results</span>
                  <kbd className="rounded border border-slate-700 bg-[#0b1229] px-1.5 py-0.5 font-mono text-[11px] text-slate-200">
                    ↑ / ↓ / Enter
                  </kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span>Close Dialog or Palette</span>
                  <kbd className="rounded border border-slate-700 bg-[#0b1229] px-1.5 py-0.5 font-mono text-[11px] text-slate-200">
                    Esc
                  </kbd>
                </div>
              </div>
            </section>

            {/* Group 4: Privacy & Security (Danger Zone clearly separated) */}
            <section className="space-y-2.5 pt-2 border-t border-slate-800">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Privacy &amp; Vault Controls</span>
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                PocketPDF processes documents client-side in your browser without uploading files.
                Original files on your device storage are never altered.
              </p>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onRequestPanicWipe();
                }}
                disabled={!hasSessionData}
                className="w-full flex items-center justify-between gap-3 min-h-[48px] px-4 rounded-xl border border-rose-500/40 bg-rose-500/10 text-left text-sm font-semibold text-rose-200 hover:bg-rose-500/18 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <Trash2 className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
                  <span>Clear Session &amp; Overwrite Buffers</span>
                </span>
                <span className="text-[11px] font-mono tabular-nums text-rose-300 shrink-0">
                  {loadedFileCount} PDF · {receiptCount} rec
                </span>
              </button>
            </section>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar (5 cleanly spaced items, <=68px height) */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="lg:hidden glass-bar fixed bottom-0 inset-x-0 z-30 border-t px-1.5 py-1.5"
      >
        <div className="grid grid-cols-5 gap-1">
          {MOBILE_PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onSelectSection(item.id);
                }}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-xl text-[11px] font-medium transition-colors ${
                  active ? 'bg-[#00E5FF]/14 text-[#00E5FF]' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-4.5 h-4.5" aria-hidden="true" />
                <span className="truncate max-w-full px-0.5">{item.label}</span>
                {item.id === 'receipts' && receiptCount > 0 && (
                  <span className="absolute top-1 right-2.5 text-[10px] font-mono tabular-nums text-emerald-400">
                    {receiptCount}
                  </span>
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setDrawerOpen((prev) => !prev)}
            aria-expanded={drawerOpen}
            aria-label="Open More Workspaces and Settings"
            className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-xl text-[11px] font-medium transition-colors ${
              drawerOpen || activeSection === 'reader' || activeSection === 'metadata'
                ? 'bg-[#00E5FF]/14 text-[#00E5FF]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Menu className="w-4.5 h-4.5" aria-hidden="true" />
            <span>More</span>
          </button>
        </div>
      </nav>
    </div>
  );
};
