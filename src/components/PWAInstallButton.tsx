import React, { useEffect, useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  alwaysShowGuideFallback?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  alwaysShowGuideFallback = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    if (!showGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showGuide]);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg bg-cyan-500 text-slate-950 font-semibold text-sm hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
      >
        <Download className="w-4 h-4" aria-hidden="true" />
        Install Offline App
      </button>
    );
  }

  if (isIOS || alwaysShowGuideFallback) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg border border-slate-700 bg-[#0b1229] text-slate-100 font-medium text-sm hover:border-cyan-500/60 hover:text-cyan-200 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
        >
          <Smartphone className="w-4 h-4 text-cyan-400" aria-hidden="true" />
          {isIOS ? 'Install on iOS' : 'Install as PWA'}
        </button>

        {showGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          >
            <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0b1229] p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-4">
                <h3 id="pwa-install-title" className="text-lg font-semibold text-slate-100">
                  Install PocketPDF Offline
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close installation guide"
                  className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 transition-colors"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
              <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                Install PocketPDF directly to your home screen for instant offline access with zero
                network dependencies.
              </p>
              <ol className="mt-4 space-y-2.5 text-sm text-slate-300 list-decimal list-inside">
                {isIOS ? (
                  <>
                    <li>
                      Tap the <strong className="text-slate-100">Share</strong> icon in Safari.
                    </li>
                    <li>
                      Scroll down and select{' '}
                      <strong className="text-slate-100">Add to Home Screen</strong>.
                    </li>
                    <li>
                      Launch PocketPDF from your home screen — works completely offline.
                    </li>
                  </>
                ) : (
                  <>
                    <li>
                      On Android Chrome, open the browser menu and tap{' '}
                      <strong className="text-slate-100">Install app</strong> or{' '}
                      <strong className="text-slate-100">Add to Home screen</strong>.
                    </li>
                    <li>
                      On Desktop Chromium/Edge, click the{' '}
                      <strong className="text-slate-100">Install</strong> icon in the address bar.
                    </li>
                  </>
                )}
              </ol>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-6 w-full min-h-[44px] rounded-lg bg-cyan-500 text-slate-950 font-semibold text-sm hover:bg-cyan-400 transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-[#0b1229] px-3.5 py-2 text-xs font-medium text-emerald-300 shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Offline Mode Active — All PDF tools run 100% locally.</span>
    </div>
  );
};
