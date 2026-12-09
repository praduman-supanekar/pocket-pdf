import React, { useState } from 'react';
import {
  AlertCircle,
  Award,
  Barcode,
  Download,
  FileImage,
  GraduationCap,
  Plus,
  QrCode,
  Receipt,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { convertModernImagesToPdf } from '../core/browserPdfOps';
import {
  buildAcademicCoverAndBibPdf,
  generateCertificatePdf,
  generateGstInvoicePdf,
  generatePrintableQrBadgePdf,
  generateRentReceiptPdf,
  inspectPdf,
  stampBarcodeOnPdf,
  type BarcodePlacement,
  type BarcodeSymbology,
  type CitationStyle,
  type GstInvoiceLineItem,
  type QrBadgeKind,
} from '../core/pdfEngine';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import type { ToolId } from './toolRegistry';
import { ActionButton } from './ui/ActionButton';

interface ToolsV41BuildersPanelsProps {
  activeToolId: ToolId;
  primaryFile: LoadedPdfFile | null;
  onChainOutput: (bytes: Uint8Array, name: string) => Promise<void>;
  onRecordReceipt: (entry: SessionReceiptEntry) => void;
  onNotify: (tone: ToastTone, title: string, detail?: string) => void;
}

interface PdfOutputState {
  bytes: Uint8Array;
  filename: string;
  receipt: PrivacyReceipt;
  notes: string[];
}

const DEMO_SVG_BANNER = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#1e1b4b"/>
    </linearGradient>
  </defs>
  <rect width="960" height="540" fill="url(#bg)"/>
  <rect x="44" y="44" width="872" height="452" rx="22" fill="none" stroke="#22d3ee" stroke-width="3" opacity="0.7"/>
  <text x="86" y="156" fill="#22d3ee" font-family="sans-serif" font-size="22" font-weight="700" letter-spacing="3">POCKETPDF OFFLINE VECTOR ASSET</text>
  <text x="86" y="242" fill="#ffffff" font-family="sans-serif" font-size="52" font-weight="800">WebP / SVG / BMP / GIF</text>
  <text x="86" y="306" fill="#cbd5e1" font-family="sans-serif" font-size="30">Converted 100% locally via Canvas 2D + pdf-lib</text>
  <rect x="86" y="362" width="320" height="54" rx="12" fill="#7c3aed"/>
  <text x="116" y="397" fill="#ffffff" font-family="sans-serif" font-size="20" font-weight="700">Zero Cloud Upload Proof</text>
</svg>`;

export const ToolsV41BuildersPanels: React.FC<ToolsV41BuildersPanelsProps> = ({
  activeToolId,
  primaryFile,
  onChainOutput,
  onRecordReceipt,
  onNotify,
}) => {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<PdfOutputState | null>(null);

  // Tool 13: Linear Barcode Stamper
  const [barcodeSymbology, setBarcodeSymbology] = useState<BarcodeSymbology>('code128');
  const [barcodeValue, setBarcodeValue] = useState('PKT-2026-84920');
  const [barcodeLabel, setBarcodeLabel] = useState('WAREHOUSE DISPATCH TAG');
  const [barcodePlacement, setBarcodePlacement] = useState<BarcodePlacement>('standalone');
  const [barcodeScope, setBarcodeScope] = useState<'first' | 'last' | 'all'>('first');

  // Tool 14: QR Badge Maker (UPI / Wi-Fi / vCard)
  const [qrKind, setQrKind] = useState<QrBadgeKind>('upi');
  const [upiId, setUpiId] = useState('studio@okaxis');
  const [payeeName, setPayeeName] = useState('PocketPDF Studio');
  const [upiAmount, setUpiAmount] = useState('499');
  const [upiNote, setUpiNote] = useState('Invoice');
  const [wifiSsid, setWifiSsid] = useState('StudioGuest_5G');
  const [wifiPassword, setWifiPassword] = useState('SecureVault2026');
  const [wifiSecurity, setWifiSecurity] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [contactName, setContactName] = useState('Aarav Deshmukh');
  const [contactOrg, setContactOrg] = useState('Deccan Engineering LLP');
  const [contactPhone, setContactPhone] = useState('+919876543210');
  const [contactEmail, setContactEmail] = useState('aarav@deccan.example');

  // Tool 15: WebP / SVG / BMP / GIF → PDF
  const [modernImages, setModernImages] = useState<Array<{ name: string; blob: Blob; size: number }>>([]);
  const [imagePreset, setImagePreset] = useState<'A4' | 'LETTER' | 'FIT'>('A4');

  // Tool 16: Office Document Builder (GST Invoice / Rent Receipt / Certificate)
  const [officeTab, setOfficeTab] = useState<'gst' | 'rent' | 'cert'>('gst');
  const [invNumber, setInvNumber] = useState('INV-2026-0412');
  const [invDate, setInvDate] = useState('2026-12-09');
  const [sellerName, setSellerName] = useState('Sahyadri Digital Systems Pvt Ltd');
  const [sellerGstin, setSellerGstin] = useState('27AABCS1429B1ZB');
  const [sellerAddress, setSellerAddress] = useState('Plot 14, Baner Road, Pune, Maharashtra 411045');
  const [buyerName, setBuyerName] = useState('Konkan Logistics Co-op');
  const [buyerGstin, setBuyerGstin] = useState('27AADCK8821M1Z4');
  const [buyerAddress, setBuyerAddress] = useState('MIDC Phase II, Ratnagiri, Maharashtra 415639');
  const [interStateIgst, setInterStateIgst] = useState(false);
  const [invItems, setInvItems] = useState<GstInvoiceLineItem[]>([
    { description: 'Offline PDF Compliance Suite License', hsnSac: '998314', qty: 1, unitPrice: 12000, gstRatePercent: 18 },
    { description: 'On-Site Privacy Audit & Setup', hsnSac: '998313', qty: 2, unitPrice: 4500, gstRatePercent: 18 },
  ]);

  const [rentReceiptNo, setRentReceiptNo] = useState('HRA-2026-12');
  const [rentDate, setRentDate] = useState('2026-12-01');
  const [tenantName, setTenantName] = useState('Rohan Kulkarni');
  const [landlordName, setLandlordName] = useState('Suresh Patil');
  const [landlordPan, setLandlordPan] = useState('ABCPP4321K');
  const [propertyAddress, setPropertyAddress] = useState('Flat 402, Shivaji Nagar, Pune 411005');
  const [rentPeriod, setRentPeriod] = useState('December 2026');
  const [rentAmount, setRentAmount] = useState('18500');
  const [rentMode, setRentMode] = useState('UPI / Bank Transfer');

  const [certTitle, setCertTitle] = useState('Certificate of Excellence');
  const [certRecipient, setCertRecipient] = useState('Priya Joshi');
  const [certReason, setCertReason] = useState(
    'For outstanding leadership in deploying zero-upload privacy-first engineering workflows.'
  );
  const [certIssuer, setCertIssuer] = useState('Dr. Vikram Gokhale');
  const [certIssuerTitle, setCertIssuerTitle] = useState('Director of Engineering');
  const [certDate, setCertDate] = useState('2026-12-09');
  const [certId, setCertId] = useState('CERT-PKT-2026-881');

  // Tool 17: Academic Cover Sheet + Bibliography
  const [citationStyle, setCitationStyle] = useState<CitationStyle>('IEEE');
  const [paperTitle, setPaperTitle] = useState(
    'Deterministic Offline PDF Cryptography & Zero-Upload Edge Workflows on Mobile ARM64'
  );
  const [paperAuthors, setPaperAuthors] = useState('P. Supanekar, A. Deshmukh');
  const [paperInstitution, setPaperInstitution] = useState('Department of Computer Engineering');
  const [paperVenue, setPaperVenue] = useState('Annual Systems & Privacy Symposium 2026');
  const [paperDate, setPaperDate] = useState('December 2026');
  const [paperAbstract, setPaperAbstract] = useState(
    'Modern document workflows routinely upload sensitive identity proofs and legal contracts to third-party servers. This paper presents a deterministic, client-only PDF processing architecture executing in browser and ARM64 runtimes with cryptographic SHA-256 verification.'
  );
  const [paperKeywords, setPaperKeywords] = useState('Offline PDF, Privacy Vault, SHA-256, PWA, ARM64');
  const [citationsRaw, setCitationsRaw] = useState(
    `ISO 32000-2:2020, Document management — Portable document format — Part 2 (PDF 2.0).\nISO 19005-2:2011, Document management — Electronic document file format for long-term preservation (PDF/A-2).\nVerhoeff, J. (1969). Error Detecting Decimal Codes. Mathematical Centre Tract 29, Amsterdam.`
  );

  const baseName = primaryFile ? primaryFile.name.replace(/\.pdf$/i, '') : 'pocketpdf';

  const commitPdfResult = async (
    operation: string,
    inputBytes: Uint8Array,
    resultBytes: Uint8Array,
    filename: string,
    startTime: number,
    notes: string[],
    inputPages = 0
  ) => {
    const outInfo = await inspectPdf(resultBytes);
    const receipt = await createPrivacyReceipt({
      operation,
      inputBuffers: [inputBytes],
      outputBuffer: resultBytes,
      inputPageCount: inputPages,
      outputPageCount: outInfo.pageCount,
      durationMs: performance.now() - startTime,
    });
    setOutput({ bytes: resultBytes, filename, receipt, notes });
    onRecordReceipt({
      id: `receipt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      filename,
      bytes: resultBytes,
      receipt,
      extraNotes: notes,
    });
    onNotify('success', `${operation} Complete`, `${filename} generated 100% locally.`);
  };

  /* ---- Handlers ---- */

  const handleRunBarcode = async () => {
    setRunning(true);
    setError(null);
    setOutput(null);
    const t0 = performance.now();
    try {
      const useSource = primaryFile && barcodePlacement !== 'standalone' ? primaryFile.bytes : null;
      const res = await stampBarcodeOnPdf(useSource, {
        value: barcodeValue,
        symbology: barcodeSymbology,
        label: barcodeLabel,
        placement: useSource ? barcodePlacement : 'standalone',
        pageScope: barcodeScope,
      });
      await commitPdfResult(
        `${barcodeSymbology.toUpperCase()} Linear Barcode`,
        useSource ?? new TextEncoder().encode(barcodeValue),
        res.bytes,
        useSource
          ? `${baseName}_barcode.pdf`
          : `barcode_${barcodeSymbology}_${res.encoded.humanText.replace(/[^a-zA-Z0-9_-]/g, '')}.pdf`,
        t0,
        [
          `Symbology: ${res.encoded.symbology.toUpperCase()} (${res.encoded.modules.length} bars/spaces)`,
          `Encoded text: ${res.encoded.humanText} · Pages stamped: ${res.stampedPages}`,
        ],
        useSource ? primaryFile?.inspection.pageCount ?? 0 : 0
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to encode linear barcode.');
    } finally {
      setRunning(false);
    }
  };

  const handleRunQrBadge = async () => {
    setRunning(true);
    setError(null);
    setOutput(null);
    const t0 = performance.now();
    try {
      const res = await generatePrintableQrBadgePdf({
        kind: qrKind,
        upiId,
        payeeName,
        amountInr: upiAmount,
        note: upiNote,
        wifiSsid,
        wifiPassword,
        wifiSecurity,
        contactName,
        contactPhone,
        contactEmail,
        contactOrg,
      });
      await commitPdfResult(
        `Printable ${qrKind.toUpperCase()} QR Badge`,
        new TextEncoder().encode(res.payload),
        res.bytes,
        `qr_badge_${qrKind}.pdf`,
        t0,
        [
          `ISO/IEC 18004 QR Version ${res.qrVersion}-M · A5 printable standee PDF`,
          `Payload: ${res.payload.slice(0, 72)}${res.payload.length > 72 ? '…' : ''}`,
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate QR badge PDF.');
    } finally {
      setRunning(false);
    }
  };

  const handlePickModernImages = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    if (picked.length === 0) return;
    setModernImages((prev) => [
      ...prev,
      ...picked.map((f) => ({ name: f.name, blob: f, size: f.size })),
    ]);
    setError(null);
    e.target.value = '';
  };

  const handleAddDemoSvgImage = () => {
    const blob = new Blob([DEMO_SVG_BANNER], { type: 'image/svg+xml' });
    setModernImages((prev) => [
      ...prev,
      { name: `pocketpdf-demo-vector-${prev.length + 1}.svg`, blob, size: blob.size },
    ]);
    setError(null);
    onNotify('info', 'Demo SVG Loaded', 'Tap Convert Images to PDF to generate a crisp vector-rasterized PDF.');
  };

  const handleRunModernImageToPdf = async () => {
    if (modernImages.length === 0) {
      setError('Select at least one WebP, SVG, BMP, GIF, PNG, or JPG image (or load the Demo SVG).');
      return;
    }
    setRunning(true);
    setError(null);
    setOutput(null);
    const t0 = performance.now();
    try {
      const res = await convertModernImagesToPdf(
        modernImages.map((m) => ({ name: m.name, blob: m.blob })),
        { preset: imagePreset }
      );
      const firstBuf = new Uint8Array(await modernImages[0].blob.arrayBuffer());
      await commitPdfResult(
        'Modern Image → PDF Converter',
        firstBuf,
        res.bytes,
        `images_converted_${res.pageCount}p.pdf`,
        t0,
        [
          `Converted ${res.pageCount} image(s) (${res.convertedNames.join(', ')})`,
          `Page preset: ${imagePreset} · Decoded 100% locally via Canvas 2D`,
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to convert images to PDF.');
    } finally {
      setRunning(false);
    }
  };

  const handleRunOfficeBuilder = async () => {
    setRunning(true);
    setError(null);
    setOutput(null);
    const t0 = performance.now();
    try {
      if (officeTab === 'gst') {
        const res = await generateGstInvoicePdf({
          invoiceNumber: invNumber,
          invoiceDate: invDate,
          sellerName,
          sellerGstin,
          sellerAddress,
          buyerName,
          buyerGstin,
          buyerAddress,
          interStateIgst,
          items: invItems,
        });
        await commitPdfResult(
          'GST Tax Invoice PDF',
          new TextEncoder().encode(JSON.stringify({ invNumber, invItems })),
          res.bytes,
          `${invNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
          t0,
          [
            `Taxable Subtotal: Rs. ${res.subtotal.toFixed(2)} · GST: Rs. ${res.taxTotal.toFixed(2)}`,
            `Grand Total: Rs. ${res.grandTotal.toFixed(2)} (${interStateIgst ? 'IGST' : 'CGST + SGST'})`,
          ]
        );
      } else if (officeTab === 'rent') {
        const bytes = await generateRentReceiptPdf({
          receiptNumber: rentReceiptNo,
          date: rentDate,
          tenantName,
          landlordName,
          landlordPan,
          propertyAddress,
          periodLabel: rentPeriod,
          amountInr: Number(rentAmount) || 0,
          paymentMode: rentMode,
        });
        await commitPdfResult(
          'HRA Rent Receipt PDF',
          new TextEncoder().encode(`${rentReceiptNo}-${tenantName}`),
          bytes,
          `rent_receipt_${rentReceiptNo.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
          t0,
          [
            `Tenant: ${tenantName} · Period: ${rentPeriod}`,
            `Amount: Rs. ${Number(rentAmount || 0).toFixed(2)} · Revenue stamp box included`,
          ]
        );
      } else {
        const bytes = await generateCertificatePdf({
          title: certTitle,
          recipientName: certRecipient,
          reasonLine: certReason,
          issuerName: certIssuer,
          issuerTitle: certIssuerTitle,
          issueDate: certDate,
          certificateId: certId,
        });
        await commitPdfResult(
          'Printable Certificate PDF',
          new TextEncoder().encode(`${certId}-${certRecipient}`),
          bytes,
          `certificate_${certRecipient.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
          t0,
          [
            `Recipient: ${certRecipient} · ID: ${certId}`,
            'Format: A4 Landscape with dual navy & gold archival border',
          ]
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to build office PDF.');
    } finally {
      setRunning(false);
    }
  };

  const handleRunAcademicBuilder = async () => {
    setRunning(true);
    setError(null);
    setOutput(null);
    const t0 = performance.now();
    try {
      const res = await buildAcademicCoverAndBibPdf(primaryFile?.bytes ?? null, {
        style: citationStyle,
        paperTitle,
        authors: paperAuthors,
        institution: paperInstitution,
        courseOrVenue: paperVenue,
        date: paperDate,
        abstractText: paperAbstract,
        keywords: paperKeywords,
        citationsRaw,
      });
      await commitPdfResult(
        `Academic ${citationStyle} Manuscript Builder`,
        primaryFile?.bytes ?? new TextEncoder().encode(paperTitle),
        res.bytes,
        primaryFile ? `${baseName}_${citationStyle.toLowerCase()}_packaged.pdf` : `manuscript_${citationStyle.toLowerCase()}.pdf`,
        t0,
        [
          `Citation Style: ${citationStyle} · Total Pages: ${res.totalPages}`,
          `Formatted ${res.citationCount} reference(s) with hanging indent${primaryFile ? ` + merged ${primaryFile.inspection.pageCount} body pages` : ''}`,
        ],
        primaryFile?.inspection.pageCount ?? 0
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate academic PDF.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* TOOL 13: CODE-128 & EAN-13 BARCODE STAMPER */}
      {activeToolId === 'barcodeStamper' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Symbology</label>
              <div className="grid grid-cols-2 gap-2">
                {(['code128', 'ean13'] as BarcodeSymbology[]).map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => {
                      setBarcodeSymbology(sym);
                      setBarcodeValue(sym === 'ean13' ? '890123456789' : 'PKT-2026-84920');
                    }}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                      barcodeSymbology === sym
                        ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200'
                        : 'border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {sym === 'code128' ? 'Code-128B (Alphanumeric)' : 'EAN-13 (12/13 Digits)'}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                {barcodeSymbology === 'ean13' ? '12 or 13 Numeric Digits' : 'Barcode Value (ASCII)'}
              </label>
              <input
                type="text"
                value={barcodeValue}
                onChange={(e) => setBarcodeValue(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 font-mono text-sm text-white focus:border-cyan-400 focus:outline-none"
                placeholder={barcodeSymbology === 'ean13' ? '890123456789' : 'PKT-2026-84920'}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Header Label (Optional)</label>
              <input
                type="text"
                value={barcodeLabel}
                onChange={(e) => setBarcodeLabel(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Placement Mode</label>
              <select
                value={primaryFile ? barcodePlacement : 'standalone'}
                onChange={(e) => setBarcodePlacement(e.target.value as BarcodePlacement)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              >
                <option value="standalone">Standalone 4×2&quot; Thermal Label PDF</option>
                {primaryFile && <option value="bottom-right">Stamp Bottom-Right on Loaded PDF</option>}
                {primaryFile && <option value="bottom-left">Stamp Bottom-Left on Loaded PDF</option>}
                {primaryFile && <option value="top-right">Stamp Top-Right on Loaded PDF</option>}
                {primaryFile && <option value="top-left">Stamp Top-Left on Loaded PDF</option>}
              </select>
            </div>
          </div>

          {primaryFile && barcodePlacement !== 'standalone' && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-400">Page Scope:</span>
              {(['first', 'last', 'all'] as const).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => setBarcodeScope(sc)}
                  className={`rounded-md border px-2.5 py-1 text-xs capitalize ${
                    barcodeScope === sc
                      ? 'border-violet-400/70 bg-violet-500/20 text-violet-200'
                      : 'border-slate-700 bg-slate-900 text-slate-400'
                  }`}
                >
                  {sc === 'first' ? 'First Page' : sc === 'last' ? 'Last Page' : 'All Pages'}
                </button>
              ))}
            </div>
          )}

          <ActionButton
            onClick={handleRunBarcode}
            loading={running}
            icon={<Barcode className="h-4 w-4" />}
          >
            {primaryFile && barcodePlacement !== 'standalone'
              ? 'Stamp Vector Barcode on PDF'
              : 'Generate 4×2" Vector Barcode Label PDF'}
          </ActionButton>
        </div>
      )}

      {/* TOOL 14: UPI / WI-FI / VCARD QR BADGE MAKER */}
      {activeToolId === 'qrBadgeMaker' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'upi', label: 'UPI Pay Standee' },
                { id: 'wifi', label: 'Wi-Fi Guest Card' },
                { id: 'vcard', label: 'vCard Contact' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setQrKind(tab.id);
                  setError(null);
                }}
                className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                  qrKind === tab.id
                    ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-slate-600'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {qrKind === 'upi' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-slate-300">UPI ID (VPA)</label>
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
                  placeholder="merchant@okaxis"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">Payee / Shop Name</label>
                <input
                  type="text"
                  value={payeeName}
                  onChange={(e) => setPayeeName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">Fixed Amount INR (Optional)</label>
                <input
                  type="number"
                  value={upiAmount}
                  onChange={(e) => setUpiAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
                  placeholder="Leave blank for open amount"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">Payment Note</label>
                <input
                  type="text"
                  value={upiNote}
                  onChange={(e) => setUpiNote(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>
          )}

          {qrKind === 'wifi' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-slate-300">Network SSID</label>
                <input
                  type="text"
                  value={wifiSsid}
                  onChange={(e) => setWifiSsid(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">Security</label>
                <select
                  value={wifiSecurity}
                  onChange={(e) => setWifiSecurity(e.target.value as 'WPA' | 'WEP' | 'nopass')}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
                >
                  <option value="WPA">WPA / WPA2 / WPA3</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">Open (No Password)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">Password</label>
                <input
                  type="text"
                  value={wifiPassword}
                  disabled={wifiSecurity === 'nopass'}
                  onChange={(e) => setWifiPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white disabled:opacity-50"
                />
              </div>
            </div>
          )}

          {qrKind === 'vcard' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-slate-300">Full Name</label>
                <input
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">Organization / Role</label>
                <input
                  type="text"
                  value={contactOrg}
                  onChange={(e) => setContactOrg(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">Phone</label>
                <input
                  type="text"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">Email</label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>
          )}

          <ActionButton
            onClick={handleRunQrBadge}
            loading={running}
            icon={<QrCode className="h-4 w-4" />}
          >
            Generate Printable A5 {qrKind.toUpperCase()} QR Badge PDF
          </ActionButton>
        </div>
      )}

      {/* TOOL 15: WEBP / SVG / BMP / GIF -> PDF CONVERTER */}
      {activeToolId === 'modernImageToPdf' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-cyan-500/50 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25">
                <FileImage className="h-4 w-4" />
                Select WebP / SVG / BMP / GIF / PNG / JPG
                <input
                  type="file"
                  multiple
                  accept=".webp,.svg,.bmp,.gif,.png,.jpg,.jpeg,image/*"
                  onChange={handlePickModernImages}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={handleAddDemoSvgImage}
                className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400/40 bg-violet-500/15 px-3 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-500/25"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Load Demo SVG Banner
              </button>
            </div>
            <select
              value={imagePreset}
              onChange={(e) => setImagePreset(e.target.value as 'A4' | 'LETTER' | 'FIT')}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200"
            >
              <option value="A4">Fit to A4 (Auto Portrait/Landscape)</option>
              <option value="LETTER">Fit to US Letter</option>
              <option value="FIT">Exact Image Aspect Ratio</option>
            </select>
          </div>

          {modernImages.length > 0 && (
            <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/40 p-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Queued Images ({modernImages.length})</span>
                <button
                  type="button"
                  onClick={() => setModernImages([])}
                  className="text-rose-400 hover:underline"
                >
                  Clear All
                </button>
              </div>
              {modernImages.map((img, i) => (
                <div
                  key={`${img.name}-${i}`}
                  className="flex items-center justify-between rounded-lg bg-slate-900/80 px-3 py-1.5 text-xs text-slate-200"
                >
                  <span className="truncate">
                    {i + 1}. {img.name} <span className="text-slate-500">({formatBytes(img.size)})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setModernImages((prev) => prev.filter((_, idx) => idx !== i))}
                    className="text-slate-400 hover:text-rose-400"
                    aria-label={`Remove ${img.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <ActionButton
            onClick={handleRunModernImageToPdf}
            loading={running}
            icon={<FileImage className="h-4 w-4" />}
          >
            Convert {modernImages.length || ''} Image(s) to PDF Offline
          </ActionButton>
        </div>
      )}

      {/* TOOL 16: GST INVOICE, RENT RECEIPT & CERTIFICATE BUILDER */}
      {activeToolId === 'officeDocBuilder' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'gst', label: 'GST Tax Invoice' },
                { id: 'rent', label: 'HRA Rent Receipt' },
                { id: 'cert', label: 'Certificate' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setOfficeTab(tab.id);
                  setError(null);
                }}
                className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                  officeTab === tab.id
                    ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-slate-600'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {officeTab === 'gst' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <input
                  value={invNumber}
                  onChange={(e) => setInvNumber(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
                  placeholder="Invoice Number"
                />
                <input
                  value={invDate}
                  onChange={(e) => setInvDate(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
                  placeholder="Invoice Date"
                />
                <label className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-slate-200">
                  <input
                    type="checkbox"
                    checked={interStateIgst}
                    onChange={(e) => setInterStateIgst(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  Inter-State IGST (else CGST+SGST)
                </label>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/50 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">Seller / Supplier</p>
                  <input
                    value={sellerName}
                    onChange={(e) => setSellerName(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                    placeholder="Seller Name"
                  />
                  <input
                    value={sellerGstin}
                    onChange={(e) => setSellerGstin(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white"
                    placeholder="Seller GSTIN"
                  />
                  <input
                    value={sellerAddress}
                    onChange={(e) => setSellerAddress(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                    placeholder="Seller Address"
                  />
                </div>
                <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/50 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-300">Buyer / Bill To</p>
                  <input
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                    placeholder="Buyer Name"
                  />
                  <input
                    value={buyerGstin}
                    onChange={(e) => setBuyerGstin(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white"
                    placeholder="Buyer GSTIN (optional)"
                  />
                  <input
                    value={buyerAddress}
                    onChange={(e) => setBuyerAddress(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                    placeholder="Buyer Address"
                  />
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/50 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200">Invoice Line Items</span>
                  <button
                    type="button"
                    onClick={() =>
                      setInvItems((prev) => [
                        ...prev,
                        { description: 'Additional Service', hsnSac: '998314', qty: 1, unitPrice: 1000, gstRatePercent: 18 },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2 py-1 text-[11px] font-medium text-cyan-300"
                  >
                    <Plus className="h-3 w-3" /> Add Row
                  </button>
                </div>
                {invItems.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5">
                    <input
                      value={item.description}
                      onChange={(e) =>
                        setInvItems((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, description: e.target.value } : r))
                        )
                      }
                      className="col-span-5 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                      placeholder="Description"
                    />
                    <input
                      type="number"
                      value={item.qty}
                      onChange={(e) =>
                        setInvItems((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, qty: Number(e.target.value) } : r))
                        )
                      }
                      className="col-span-2 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                      placeholder="Qty"
                    />
                    <input
                      type="number"
                      value={item.unitPrice}
                      onChange={(e) =>
                        setInvItems((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, unitPrice: Number(e.target.value) } : r))
                        )
                      }
                      className="col-span-2 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                      placeholder="Rate"
                    />
                    <input
                      type="number"
                      value={item.gstRatePercent}
                      onChange={(e) =>
                        setInvItems((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, gstRatePercent: Number(e.target.value) } : r))
                        )
                      }
                      className="col-span-2 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                      placeholder="GST%"
                    />
                    <button
                      type="button"
                      disabled={invItems.length <= 1}
                      onClick={() => setInvItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 flex items-center justify-center rounded border border-slate-700 text-slate-400 hover:text-rose-400 disabled:opacity-30"
                      aria-label="Remove row"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {officeTab === 'rent' && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input value={rentReceiptNo} onChange={(e) => setRentReceiptNo(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white" placeholder="Receipt #" />
              <input value={rentDate} onChange={(e) => setRentDate(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white" placeholder="Date" />
              <input value={tenantName} onChange={(e) => setTenantName(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white" placeholder="Tenant Name" />
              <input value={landlordName} onChange={(e) => setLandlordName(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white" placeholder="Landlord Name" />
              <input value={landlordPan} onChange={(e) => setLandlordPan(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 font-mono text-xs text-white" placeholder="Landlord PAN" />
              <input value={rentPeriod} onChange={(e) => setRentPeriod(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white" placeholder="Rent Period (e.g. Dec 2026)" />
              <input type="number" value={rentAmount} onChange={(e) => setRentAmount(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white" placeholder="Amount (INR)" />
              <input value={rentMode} onChange={(e) => setRentMode(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white" placeholder="Payment Mode" />
              <input value={propertyAddress} onChange={(e) => setPropertyAddress(e.target.value)} className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white" placeholder="Property Address" />
            </div>
          )}

          {officeTab === 'cert' && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input value={certTitle} onChange={(e) => setCertTitle(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white" placeholder="Certificate Title" />
              <input value={certRecipient} onChange={(e) => setCertRecipient(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white" placeholder="Recipient Name" />
              <input value={certIssuer} onChange={(e) => setCertIssuer(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white" placeholder="Issuer Name" />
              <input value={certIssuerTitle} onChange={(e) => setCertIssuerTitle(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white" placeholder="Issuer Title" />
              <input value={certDate} onChange={(e) => setCertDate(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white" placeholder="Issue Date" />
              <input value={certId} onChange={(e) => setCertId(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 font-mono text-xs text-white" placeholder="Certificate ID" />
              <textarea
                rows={2}
                value={certReason}
                onChange={(e) => setCertReason(e.target.value)}
                className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
                placeholder="Citation / Award Reason"
              />
            </div>
          )}

          <ActionButton
            onClick={handleRunOfficeBuilder}
            loading={running}
            icon={officeTab === 'cert' ? <Award className="h-4 w-4" /> : <Receipt className="h-4 w-4" />}
          >
            {officeTab === 'gst'
              ? 'Generate GST Tax Invoice PDF'
              : officeTab === 'rent'
                ? 'Generate HRA Rent Receipt PDF'
                : 'Generate Landscape Certificate PDF'}
          </ActionButton>
        </div>
      )}

      {/* TOOL 17: ACADEMIC COVER SHEET, ABSTRACT & CITATION BIBLIOGRAPHY */}
      {activeToolId === 'academicBuilder' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {(['APA', 'IEEE', 'MLA'] as CitationStyle[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setCitationStyle(st)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    citationStyle === st
                      ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200'
                      : 'border-slate-700 bg-slate-900 text-slate-300'
                  }`}
                >
                  {st} Style
                </button>
              ))}
            </div>
            <span className="text-[11px] text-slate-400">
              {primaryFile
                ? `Will wrap loaded body PDF (${primaryFile.inspection.pageCount}p) between Cover & References`
                : 'Standalone mode (load a PDF to wrap its body pages automatically)'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              value={paperTitle}
              onChange={(e) => setPaperTitle(e.target.value)}
              className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
              placeholder="Manuscript Title"
            />
            <input
              value={paperAuthors}
              onChange={(e) => setPaperAuthors(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
              placeholder="Author(s)"
            />
            <input
              value={paperInstitution}
              onChange={(e) => setPaperInstitution(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
              placeholder="University / Department"
            />
            <input
              value={paperVenue}
              onChange={(e) => setPaperVenue(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
              placeholder="Course / Conference"
            />
            <input
              value={paperDate}
              onChange={(e) => setPaperDate(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
              placeholder="Date"
            />
            <textarea
              rows={3}
              value={paperAbstract}
              onChange={(e) => setPaperAbstract(e.target.value)}
              className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
              placeholder="Abstract paragraph"
            />
            <input
              value={paperKeywords}
              onChange={(e) => setPaperKeywords(e.target.value)}
              className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
              placeholder="Keywords (comma separated)"
            />
            <textarea
              rows={3}
              value={citationsRaw}
              onChange={(e) => setCitationsRaw(e.target.value)}
              className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 font-mono text-xs text-white"
              placeholder="One citation per line"
            />
          </div>

          <ActionButton
            onClick={handleRunAcademicBuilder}
            loading={running}
            icon={<GraduationCap className="h-4 w-4" />}
          >
            Build {citationStyle} Cover Sheet & Bibliography PDF
          </ActionButton>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {output && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <ActionButton
              onClick={() => triggerPdfDownload(output.bytes, output.filename)}
              icon={<Download className="h-4 w-4" />}
            >
              Download {output.filename} ({formatBytes(output.bytes.byteLength)})
            </ActionButton>
            <button
              type="button"
              onClick={() => onChainOutput(output.bytes, output.filename)}
              className="rounded-xl border border-violet-400/40 bg-violet-500/15 px-3.5 py-2.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/25"
            >
              Send Output Back to Studio
            </button>
          </div>
          <PrivacyReceiptPanel
            receipt={output.receipt}
            outputFilename={output.filename}
            outputBytes={output.bytes}
            onDownload={() => triggerPdfDownload(output.bytes, output.filename)}
            onChainIntoNextTool={() => void onChainOutput(output.bytes, output.filename)}
            extraNotes={output.notes}
          />
        </div>
      )}
    </div>
  );
};
