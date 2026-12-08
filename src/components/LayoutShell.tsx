import React, { useState } from 'react';
import {
  BookOpen,
  FileSearch,
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import type { NavSection } from '../types/session';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';

interface LayoutShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  toolFilter: string;
  onToolFilterChange: (value: string) => void;
  receiptCount: number;
  loadedFileCount: number;
  children: React.ReactNode;
}

interface NavItem {
  id: NavSection;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'studio', label: 'Tool Studio', mobileLabel: 'Studio', icon: Wrench },
  { id: 'reader', label: 'PDF Reader', mobileLabel: 'Reader', icon: BookOpen },
  { id: 'pipeline', label: 'Batch Pipeline', mobileLabel: 'Pipeline', icon: Layers },
  { id: 'receipts', label: 'Privacy Receipts', mobileLabel: 'Receipts', icon: ShieldCheck },
  { id: 'metadata', label: 'Metadata Inspector', mobileLabel: 'Metadata', icon: FileSearch },
];

export const LayoutShell: React.FC<LayoutShellProps> = ({
  activeSection,
  onSelectSection,
  toolFilter,
  onToolFilterChange,
  receiptCount,
  loadedFileCount,
  children,
}) => {
  const [sidebarCompact, setSidebarCompact] = useState(false);
  const isOnline = useOnlineStatus();

  const handleSearchInput = (val: string) => {
    onToolFilterChange(val);
    if (val.trim().length > 0 && activeSection !== 'studio') {
      onSelectSection('studio');
    }
  };

  return (
    <div className="vault-backdrop min-h-screen text-slate-100 flex flex-col overflow-x-hidden">
      <div className="vault-grid-layer" aria-hidden="true" />

      {/* Top Command Bar */}
      <header className="sticky top-0 z-30 h-14 lg:h-16 border-b glass-bar">
        <div className="max-w-[1440px] mx-auto h-full px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-3">
          {/* Brand Emblem + Wordmark */}
          <div className="flex items-center gap-3 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => onSelectSection('studio')}
              className="flex items-center gap-2.5 min-h-[44px] pr-1 rounded-xl text-left group shrink-0"
              aria-label="PocketPDF Home"
            >
              <span className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#00E5FF]/40 bg-[#0b1229] shadow-[0_0_20px_-4px_rgba(0,229,255,0.45)] shrink-0">
                <svg
                  viewBox="0 0 36 36"
                  fill="none"
                  className="w-6 h-6"
                  aria-hidden="true"
                >
                  <path
                    d="M9 6.5h11l7 7V28a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V8.5a2 2 0 0 1 2-2Z"
                    fill="#050816"
                    stroke="#00E5FF"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M20 6.5V12a1.5 1.5 0 0 0 1.5 1.5H27"
                    stroke="#00E5FF"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M12 18h10M12 22.5h6.5"
                    stroke="#cbd5e1"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <circle cx="25.5" cy="25.5" r="5" fill="#050816" stroke="#10B981" strokeWidth="2" />
                  <path
                    d="M23.3 25.5l1.5 1.5 3-3"
                    stroke="#10B981"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <span className="font-['Outfit'] text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap">
                Pocket<span className="text-[#00E5FF]">PDF</span>
              </span>
            </button>

            {/* Real Live Local / Offline Status Pill */}
            <div
              role="status"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300 whitespace-nowrap"
            >
              {isOnline ? (
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              )}
              <span>
                {isOnline ? '0 Bytes Uploaded · Local Mode' : 'Offline · 0 Bytes Uploaded'}
              </span>
            </div>
          </div>

          {/* Quick Tool Filter Search + PWA Install */}
          <div className="flex items-center gap-2.5 min-w-0 flex-1 sm:flex-initial justify-end">
            <div className="relative w-full max-w-[190px] sm:max-w-[240px] md:max-w-[270px]">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={toolFilter}
                onChange={(e) => handleSearchInput(e.target.value)}
                placeholder="Filter 28 tools..."
                aria-label="Filter PDF tools"
                className="w-full min-h-[40px] rounded-xl border border-slate-700/80 bg-[#0b1229]/85 pl-9 pr-8 py-1.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#00E5FF] focus:outline-none transition-colors"
              />
              {toolFilter && (
                <button
                  type="button"
                  onClick={() => onToolFilterChange('')}
                  aria-label="Clear tool filter"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="hidden md:flex shrink-0">
              <PWAInstallButton />
            </div>
          </div>
        </div>
      </header>

      {/* Main Responsive Workspace Grid */}
      <div className="relative z-10 flex-1 w-full max-w-[1440px] mx-auto flex min-w-0">
        {/* Desktop Collapsible Glass Sidebar (>=1024px) */}
        <aside
          aria-label="Vault navigation"
          className={`hidden lg:flex flex-col shrink-0 border-r border-slate-800/80 bg-[#070d22]/70 backdrop-blur-xl transition-[width] duration-200 sticky top-16 h-[calc(100vh-4rem)] ${
            sidebarCompact ? 'w-[78px]' : 'w-[248px]'
          }`}
        >
          <div className="p-3 flex-1 flex flex-col gap-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              const badgeVal =
                item.id === 'receipts' && receiptCount > 0
                  ? receiptCount
                  : item.id === 'studio' && loadedFileCount > 0
                    ? loadedFileCount
                    : null;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectSection(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  aria-label={sidebarCompact ? item.label : undefined}
                  title={sidebarCompact ? item.label : undefined}
                  className={`relative flex items-center gap-3 min-h-[46px] rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    sidebarCompact ? 'justify-center' : 'justify-between'
                  } ${
                    isActive
                      ? 'bg-[#00E5FF]/12 text-[#00E5FF] border border-[#00E5FF]/35 shadow-[inset_0_1px_0_rgba(0,229,255,0.12)]'
                      : 'text-slate-300 hover:bg-slate-800/60 hover:text-slate-100 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-5 h-5 shrink-0 ${isActive ? 'text-[#00E5FF]' : 'text-slate-400'}`}
                    />
                    {!sidebarCompact && <span className="truncate">{item.label}</span>}
                  </span>

                  {!sidebarCompact && badgeVal !== null && (
                    <span className="font-mono tabular-nums text-xs px-2 py-0.5 rounded-md bg-[#050816] border border-slate-700/80 text-slate-200">
                      {badgeVal}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="p-3 border-t border-slate-800/80 space-y-2">
            {!sidebarCompact && (
              <p className="px-2 text-xs text-slate-500 leading-relaxed">
                Pure JS <span className="font-mono text-slate-400">pdf-lib</span> · MIT License
              </p>
            )}
            <button
              type="button"
              onClick={() => setSidebarCompact((prev) => !prev)}
              aria-expanded={!sidebarCompact}
              aria-label={sidebarCompact ? 'Expand navigation sidebar' : 'Collapse navigation sidebar'}
              className={`w-full flex items-center gap-2.5 min-h-[44px] rounded-xl px-3 text-xs font-medium text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 transition-colors ${
                sidebarCompact ? 'justify-center' : 'justify-start'
              }`}
            >
              {sidebarCompact ? (
                <PanelLeftOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <>
                  <PanelLeftClose className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Compact Sidebar</span>
                </>
              )}
            </button>
          </div>
        </aside>

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 pt-5 lg:pt-7 pb-28 lg:pb-12">
          {/* Compact mobile status line so 360px-420px users also see live Zero-Upload status */}
          <div className="sm:hidden mb-4 flex items-center justify-between gap-2 text-xs text-emerald-300">
            <span className="inline-flex items-center gap-1.5 font-medium">
              {isOnline ? (
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              )}
              <span>{isOnline ? '0 Bytes Uploaded · Local Mode' : 'Offline · Local Mode'}</span>
            </span>
            <PWAInstallButton />
          </div>

          {children}
        </main>
      </div>

      {/* Mobile Fixed Frosted-Glass Bottom Navigation Bar (<1024px) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-800/90 glass-bar px-2 pt-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))]"
      >
        <div className="max-w-lg mx-auto grid grid-cols-5 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            const count = item.id === 'receipts' && receiptCount > 0 ? receiptCount : null;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center min-h-[48px] rounded-xl px-1 py-1 text-[11px] font-medium transition-colors ${
                  isActive
                    ? 'bg-[#00E5FF]/14 text-[#00E5FF]'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className="relative">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                  {count !== null && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-emerald-500 text-[#050816] font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {count}
                    </span>
                  )}
                </span>
                <span className="mt-0.5 leading-tight whitespace-nowrap">{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
};
