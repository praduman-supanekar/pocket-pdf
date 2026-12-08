import React, { useState } from 'react';
import { Check, Copy, Smartphone, Terminal } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface CommandItem {
  label: string;
  cmd: string;
}

const CLI_COMMANDS: CommandItem[] = [
  { label: 'Merge multiple PDFs', cmd: 'node cli.mjs merge out.pdf a.pdf b.pdf' },
  { label: 'Split exact page range', cmd: 'node cli.mjs split input.pdf "1-2, 4" out.pdf' },
  { label: 'Rotate all pages 90°', cmd: 'node cli.mjs rotate input.pdf 90 out.pdf' },
  { label: 'Diagonal watermark', cmd: 'node cli.mjs watermark input.pdf "CONFIDENTIAL" out.pdf' },
  { label: 'Scrub hidden metadata', cmd: 'node cli.mjs scrub input.pdf clean.pdf' },
  { label: 'Inspect metadata & SHA-256', cmd: 'node cli.mjs inspect input.pdf' },
  { label: 'Run local RSS/heap benchmark', cmd: 'npm run bench' },
];

export const CliPwaView: React.FC = () => {
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const handleCopy = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(cmd);
      setTimeout(() => setCopiedCmd(null), 1600);
    } catch {
      // Clipboard may be unavailable
    }
  };

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <p className="text-xs font-medium text-cyan-400">Android Termux ARM64 & Offline PWA</p>
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-50">
          Zero-Server Local Deployment
        </h1>
        <p className="text-sm md:text-base text-slate-400 max-w-2xl">
          Run PocketPDF as an installable Android/Desktop PWA or directly from Termux ARM64 shell
          scripts with Node.js 22/24 — zero Docker, zero Java, ₹0 server cost.
        </p>
      </div>

      {/* PWA Install Card */}
      <section className="rounded-xl border border-slate-800 bg-[#0b1229] p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-cyan-400 text-sm font-semibold">
            <Smartphone className="w-4 h-4" aria-hidden="true" />
            <span>Installable Offline PWA</span>
          </div>
          <p className="text-sm text-slate-300 max-w-xl">
            Cached by an offline-first Service Worker. Add PocketPDF to your Android home screen and
            process sensitive PDFs even in airplane mode.
          </p>
        </div>
        <div className="shrink-0">
          <PWAInstallButton alwaysShowGuideFallback={true} />
        </div>
      </section>

      {/* Termux CLI Commands */}
      <section className="rounded-xl border border-slate-800 bg-[#0b1229] p-5 md:p-6 space-y-4">
        <div className="flex items-center gap-2 text-slate-100">
          <Terminal className="w-4 h-4 text-cyan-400" aria-hidden="true" />
          <h2 className="text-base font-semibold">Termux ARM64 & Desktop CLI Commands</h2>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#050816] p-4 font-mono text-xs text-slate-300 space-y-1 overflow-x-auto">
          <p className="text-slate-500"># Termux quick start (Node 22 / Node 24 ARM64)</p>
          <p>pkg update && pkg install nodejs-lts git</p>
          <p>npm install --no-audit --no-fund</p>
          <p>node cli.mjs --help</p>
        </div>

        <div className="divide-y divide-slate-800/80 border-t border-slate-800/80">
          {CLI_COMMANDS.map((item) => (
            <div
              key={item.cmd}
              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-xs text-slate-400">{item.label}</p>
                <code className="block mt-0.5 text-xs sm:text-sm font-mono text-cyan-200 break-all">
                  {item.cmd}
                </code>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(item.cmd)}
                aria-label={`Copy command: ${item.label}`}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-slate-800 bg-[#050816] text-xs font-medium text-slate-300 hover:border-cyan-500/60 hover:text-cyan-200 shrink-0 self-start sm:self-center"
              >
                {copiedCmd === item.cmd ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Copy
                  </>
                )}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Architecture Comparison Table */}
      <section className="rounded-xl border border-slate-800 bg-[#0b1229] p-5 md:p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-100">
          Why PocketPDF vs. Server-Side & Cloud Tools
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Dimension</th>
                <th className="py-2.5 px-4 font-semibold text-cyan-300">PocketPDF</th>
                <th className="py-2.5 px-4 font-medium">Stirling-PDF (Docker)</th>
                <th className="py-2.5 pl-4 font-medium">Online PDF Sites</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs sm:text-sm">
              <tr>
                <td className="py-3 pr-4 text-slate-400">File Uploads</td>
                <td className="py-3 px-4 text-emerald-300 font-medium">Zero (100% on-device)</td>
                <td className="py-3 px-4 text-slate-300">Self-hosted server</td>
                <td className="py-3 pl-4 text-rose-300">Uploaded to 3rd-party cloud</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 text-slate-400">Runtime Footprint</td>
                <td className="py-3 px-4 font-mono tabular-nums text-slate-100">
                  Pure JS (~45 MB RSS)
                </td>
                <td className="py-3 px-4 text-slate-300">JVM + Docker (~500 MB+)</td>
                <td className="py-3 pl-4 text-slate-300">Requires internet</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 text-slate-400">Android Termux ARM64</td>
                <td className="py-3 px-4 text-emerald-300 font-medium">Native CLI + PWA</td>
                <td className="py-3 px-4 text-slate-400">Requires proot/Docker</td>
                <td className="py-3 pl-4 text-slate-400">No CLI</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 text-slate-400">Cryptographic Proof</td>
                <td className="py-3 px-4 text-emerald-300 font-medium">
                  Input/Output SHA-256 Receipt
                </td>
                <td className="py-3 px-4 text-slate-400">Not built-in</td>
                <td className="py-3 pl-4 text-slate-400">None</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 text-slate-400">Hosting Cost</td>
                <td className="py-3 px-4 font-mono text-emerald-300 font-medium">₹0</td>
                <td className="py-3 px-4 text-slate-300">VPS / Home Server</td>
                <td className="py-3 pl-4 text-slate-300">Paywalls / File limits</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
