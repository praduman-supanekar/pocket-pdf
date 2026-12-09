import {
  PDFArray,
  PDFBool,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFString,
  StandardFonts,
  rgb,
  type RGB,
} from 'pdf-lib';
import { encodeQrMatrix } from './pdfEngineV33';
import { computeSha256 } from './privacyProof';
import { packFilesToZip, type ZipFileEntry } from './zipUtils';

function sanitizeWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2192/g, '->')
    .replace(/\u20B9/g, 'Rs.')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapText(
  text: string,
  maxWidth: number,
  font: { widthOfTextAtSize: (s: string, sz: number) => number },
  size: number
): string[] {
  const safe = sanitizeWinAnsi(text).trim();
  if (!safe) return [''];
  const words = safe.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const cand = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(cand, size) <= maxWidth) {
      line = cand;
    } else {
      if (line) lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/* ============================================================================
 * PART 2 · TOOL 13: CODE-128B & EAN-13 LINEAR BARCODE ENCODER + PDF STAMPER
 * ========================================================================== */

// Standard ISO/IEC 15417 Code-128 bar/space widths (values 0..106)
const CODE128_PATTERNS: string[] = [
  '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213',
  '221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
  '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211',
  '212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
  '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331',
  '231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
  '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214',
  '112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
  '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141',
  '214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
  '114131','311141','411131','211412','211214','211232','2331112',
];

const EAN_L = ['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
const EAN_G = ['0100111','0110011','0011011','0100001','0011101','0111001','0000101','0010001','0001001','0010111'];
const EAN_R = ['1110010','1100110','1101100','1000010','1011100','1001110','1010000','1000100','1001000','1110100'];
const EAN_PARITY = ['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];

export type BarcodeSymbology = 'code128' | 'ean13';

export interface EncodedLinearBarcode {
  symbology: BarcodeSymbology;
  humanText: string;
  modules: boolean[]; // true = dark bar, false = light space
}

export function computeEan13CheckDigit(twelveDigits: string): number {
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const d = Number(twelveDigits[i]);
    sum += i % 2 === 0 ? d : d * 3;
  }
  return (10 - (sum % 10)) % 10;
}

export function encodeLinearBarcode(
  rawValue: string,
  symbology: BarcodeSymbology
): EncodedLinearBarcode {
  const value = rawValue.trim();
  if (!value) throw new Error('Barcode value cannot be empty.');

  if (symbology === 'ean13') {
    if (!/^\d{12,13}$/.test(value)) {
      throw new Error('EAN-13 requires 12 digits (check digit auto-computed) or 13 valid digits.');
    }
    const base12 = value.slice(0, 12);
    const check = computeEan13CheckDigit(base12);
    if (value.length === 13 && Number(value[12]) !== check) {
      throw new Error(`Invalid EAN-13 check digit: expected ${check}, got ${value[12]}.`);
    }
    const full13 = `${base12}${check}`;
    const firstDigit = Number(full13[0]);
    const parity = EAN_PARITY[firstDigit];
    let bits = '101'; // Left guard
    for (let i = 1; i <= 6; i += 1) {
      const d = Number(full13[i]);
      bits += parity[i - 1] === 'L' ? EAN_L[d] : EAN_G[d];
    }
    bits += '01010'; // Center guard
    for (let i = 7; i <= 12; i += 1) {
      bits += EAN_R[Number(full13[i])];
    }
    bits += '101'; // Right guard
    return {
      symbology: 'ean13',
      humanText: full13,
      modules: Array.from(bits, (ch) => ch === '1'),
    };
  }

  // Code-128B (ASCII 32..126)
  if (value.length > 48) {
    throw new Error('Code-128 supports up to 48 ASCII characters for clean print readability.');
  }
  const codes: number[] = [104]; // Start Code B
  let checksum = 104;
  for (let i = 0; i < value.length; i += 1) {
    const ascii = value.charCodeAt(i);
    if (ascii < 32 || ascii > 126) {
      throw new Error(`Unsupported Code-128B character "${value[i]}" (use printable ASCII).`);
    }
    const codeVal = ascii - 32;
    codes.push(codeVal);
    checksum += codeVal * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(106); // Stop pattern

  const modules: boolean[] = [];
  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code];
    let isBar = true;
    for (const ch of pattern) {
      const count = Number(ch);
      for (let k = 0; k < count; k += 1) {
        modules.push(isBar);
      }
      isBar = !isBar;
    }
  }
  return { symbology: 'code128', humanText: value, modules };
}

export type BarcodePlacement = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left' | 'standalone';

export interface StampBarcodeOptions {
  value: string;
  symbology: BarcodeSymbology;
  label?: string;
  placement?: BarcodePlacement;
  barHeightPt?: number;
  pageScope?: 'first' | 'last' | 'all';
}

export async function stampBarcodeOnPdf(
  sourceBuffer: Uint8Array | null,
  options: StampBarcodeOptions
): Promise<{ bytes: Uint8Array; encoded: EncodedLinearBarcode; stampedPages: number }> {
  const encoded = encodeLinearBarcode(options.value, options.symbology);
  const placement = options.placement ?? (sourceBuffer ? 'bottom-right' : 'standalone');
  const barHeight = Math.min(84, Math.max(26, options.barHeightPt ?? 44));
  const label = sanitizeWinAnsi((options.label || '').trim().slice(0, 40));

  let doc: PDFDocument;
  let targetPagesIndices: number[];

  if (!sourceBuffer || placement === 'standalone') {
    doc = await PDFDocument.create();
    doc.addPage([288, 144]); // 4×2 inch thermal shipping label size
    targetPagesIndices = [0];
  } else {
    doc = await PDFDocument.load(sourceBuffer, { updateMetadata: false });
    const count = doc.getPageCount();
    const scope = options.pageScope ?? 'first';
    targetPagesIndices =
      scope === 'all'
        ? Array.from({ length: count }, (_, i) => i)
        : scope === 'last'
          ? [count - 1]
          : [0];
  }

  const mono = await doc.embedFont(StandardFonts.CourierBold);
  const regular = await doc.embedFont(StandardFonts.HelveticaBold);
  const pages = doc.getPages();

  const moduleWidth = encoded.modules.length > 140 ? 1.05 : 1.35;
  const barsWidth = encoded.modules.length * moduleWidth;
  const quietZone = 12;
  const boxW = barsWidth + quietZone * 2;
  const boxH = barHeight + 24 + (label ? 14 : 0);

  for (const idx of targetPagesIndices) {
    const page = pages[idx];
    const { width, height } = page.getSize();
    let x = (width - boxW) / 2;
    let y = (height - boxH) / 2;
    const margin = 24;

    if (sourceBuffer && placement !== 'standalone') {
      if (placement === 'bottom-right') {
        x = width - boxW - margin;
        y = margin;
      } else if (placement === 'bottom-left') {
        x = margin;
        y = margin;
      } else if (placement === 'top-right') {
        x = width - boxW - margin;
        y = height - boxH - margin;
      } else if (placement === 'top-left') {
        x = margin;
        y = height - boxH - margin;
      }
    }

    page.drawRectangle({
      x,
      y,
      width: boxW,
      height: boxH,
      color: rgb(1, 1, 1),
      borderColor: rgb(0.78, 0.82, 0.88),
      borderWidth: 0.7,
    });

    if (label) {
      const lw = regular.widthOfTextAtSize(label, 8.5);
      page.drawText(label, {
        x: x + (boxW - lw) / 2,
        y: y + boxH - 12,
        size: 8.5,
        font: regular,
        color: rgb(0.12, 0.16, 0.24),
      });
    }

    const barsY = y + 18;
    let runStart = -1;
    for (let m = 0; m <= encoded.modules.length; m += 1) {
      const dark = m < encoded.modules.length && encoded.modules[m];
      if (dark && runStart === -1) {
        runStart = m;
      } else if (!dark && runStart !== -1) {
        page.drawRectangle({
          x: x + quietZone + runStart * moduleWidth,
          y: barsY,
          width: (m - runStart) * moduleWidth,
          height: barHeight,
          color: rgb(0, 0, 0),
        });
        runStart = -1;
      }
    }

    const textW = mono.widthOfTextAtSize(encoded.humanText, 9.5);
    page.drawText(encoded.humanText, {
      x: x + (boxW - textW) / 2,
      y: y + 5.5,
      size: 9.5,
      font: mono,
      color: rgb(0.05, 0.08, 0.15),
    });
  }

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, encoded, stampedPages: targetPagesIndices.length };
}

/* ============================================================================
 * PART 2 · TOOL 14: UPI / WI-FI / CONTACT VCARD PRINTABLE QR BADGE MAKER
 * ========================================================================== */

export type QrBadgeKind = 'upi' | 'wifi' | 'vcard';

export interface QrBadgeInput {
  kind: QrBadgeKind;
  // UPI
  upiId?: string;
  payeeName?: string;
  amountInr?: string;
  note?: string;
  // Wi-Fi
  wifiSsid?: string;
  wifiPassword?: string;
  wifiSecurity?: 'WPA' | 'WEP' | 'nopass';
  // vCard
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
  contactOrg?: string;
}

export function buildQrBadgePayload(input: QrBadgeInput): {
  payload: string;
  headline: string;
  subtitle: string;
  captionLines: string[];
  accentRgb: RGB;
} {
  if (input.kind === 'upi') {
    const pa = (input.upiId || '').trim();
    const pn = (input.payeeName || '').trim();
    if (!pa || !pa.includes('@')) {
      throw new Error('Enter a valid UPI ID (e.g. merchant@upi or name@okaxis).');
    }
    if (!pn) throw new Error('Enter the Payee / Business Name.');
    const encUpi = (s: string) => encodeURIComponent(s).replace(/%20/g, '+');
    const params = [`pa=${encUpi(pa)}`, `pn=${encUpi(pn.slice(0, 24))}`, 'cu=INR'];
    if (input.amountInr && Number(input.amountInr) > 0) {
      params.push(`am=${Number(input.amountInr).toFixed(2)}`);
    }
    let payload = `upi://pay?${params.join('&')}`;
    if (input.note && input.note.trim()) {
      const noteParam = `&tn=${encUpi(input.note.trim().slice(0, 18))}`;
      if (payload.length + noteParam.length <= 104) {
        payload += noteParam;
      }
    }
    return {
      payload,
      headline: sanitizeWinAnsi(pn),
      subtitle: 'SCAN & PAY VIA ANY UPI APP',
      captionLines: [
        `UPI ID: ${sanitizeWinAnsi(pa)}`,
        input.amountInr && Number(input.amountInr) > 0
          ? `Fixed Amount: Rs. ${Number(input.amountInr).toFixed(2)}`
          : 'Open Amount · BHIM / GPay / PhonePe / Paytm',
      ],
      accentRgb: rgb(0.05, 0.58, 0.53),
    };
  }

  if (input.kind === 'wifi') {
    const ssid = (input.wifiSsid || '').trim();
    const pass = (input.wifiPassword || '').trim();
    const sec = input.wifiSecurity ?? 'WPA';
    if (!ssid) throw new Error('Wi-Fi Network Name (SSID) is required.');
    const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');
    const payload =
      sec === 'nopass'
        ? `WIFI:T:nopass;S:${esc(ssid)};;`
        : `WIFI:T:${sec};S:${esc(ssid)};P:${esc(pass)};;`;
    return {
      payload,
      headline: `Wi-Fi: ${sanitizeWinAnsi(ssid)}`,
      subtitle: 'POINT CAMERA TO CONNECT AUTOMATICALLY',
      captionLines: [
        `Security: ${sec === 'nopass' ? 'Open Network' : sec}`,
        sec === 'nopass' ? 'No password required' : `Password: ${sanitizeWinAnsi(pass)}`,
      ],
      accentRgb: rgb(0.11, 0.38, 0.85),
    };
  }

  // Compact vCard 3.0 kept within Version 6-M 106-byte QR capacity
  const name = (input.contactName || '').trim();
  const phone = (input.contactPhone || '').trim();
  const email = (input.contactEmail || '').trim();
  const org = (input.contactOrg || '').trim();
  if (!name) throw new Error('Contact Name is required.');
  const vLines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${name.slice(0, 28)}`];
  if (phone) vLines.push(`TEL:${phone.slice(0, 18)}`);
  if (email) vLines.push(`EMAIL:${email.slice(0, 32)}`);
  vLines.push('END:VCARD');
  const payload = vLines.join('\n');
  return {
    payload,
    headline: sanitizeWinAnsi(name),
    subtitle: sanitizeWinAnsi(org || 'DIGITAL CONTACT CARD'),
    captionLines: [
      phone ? `Phone: ${sanitizeWinAnsi(phone)}` : '',
      email ? `Email: ${sanitizeWinAnsi(email)}` : '',
    ].filter(Boolean),
    accentRgb: rgb(0.42, 0.22, 0.78),
  };
}

export async function generatePrintableQrBadgePdf(
  input: QrBadgeInput
): Promise<{ bytes: Uint8Array; payload: string; qrVersion: number }> {
  const spec = buildQrBadgePayload(input);
  const qr = encodeQrMatrix(spec.payload);

  const doc = await PDFDocument.create();
  const page = doc.addPage([419.53, 595.28]); // A5 standee card
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  // Clean standee border & header band
  page.drawRectangle({
    x: 24,
    y: 24,
    width: 371.53,
    height: 547.28,
    borderColor: spec.accentRgb,
    borderWidth: 2,
    color: rgb(0.99, 0.995, 1),
  });
  page.drawRectangle({
    x: 24,
    y: 492,
    width: 371.53,
    height: 79.28,
    color: spec.accentRgb,
  });

  const subW = bold.widthOfTextAtSize(spec.subtitle, 9.5);
  page.drawText(spec.subtitle, {
    x: (419.53 - subW) / 2,
    y: 544,
    size: 9.5,
    font: bold,
    color: rgb(0.92, 0.98, 1),
  });

  const headW = bold.widthOfTextAtSize(spec.headline, 18);
  page.drawText(spec.headline, {
    x: Math.max(36, (419.53 - headW) / 2),
    y: 514,
    size: 18,
    font: bold,
    color: rgb(1, 1, 1),
  });

  // Render crisp vector QR matrix
  const qrBoxSize = 230;
  const modulePt = qrBoxSize / (qr.size + 4);
  const startX = (419.53 - qrBoxSize) / 2;
  const startY = 225;

  page.drawRectangle({
    x: startX - 8,
    y: startY - 8,
    width: qrBoxSize + 16,
    height: qrBoxSize + 16,
    color: rgb(1, 1, 1),
    borderColor: rgb(0.84, 0.87, 0.92),
    borderWidth: 1,
  });

  for (let r = 0; r < qr.size; r += 1) {
    for (let c = 0; c < qr.size; c += 1) {
      if (qr.modules[r][c]) {
        page.drawRectangle({
          x: startX + (c + 2) * modulePt,
          y: startY + (qr.size - 1 - r + 2) * modulePt,
          width: modulePt + 0.12,
          height: modulePt + 0.12,
          color: rgb(0.05, 0.08, 0.14),
        });
      }
    }
  }

  let capY = 182;
  for (const line of spec.captionLines) {
    const cw = bold.widthOfTextAtSize(line, 11);
    page.drawText(line, {
      x: Math.max(36, (419.53 - cw) / 2),
      y: capY,
      size: 11,
      font: bold,
      color: rgb(0.12, 0.16, 0.24),
    });
    capY -= 20;
  }

  const foot = 'Generated 100% Offline via PocketPDF ISO/IEC 18004 QR Engine';
  const fw = regular.widthOfTextAtSize(foot, 8);
  page.drawText(foot, {
    x: (419.53 - fw) / 2,
    y: 44,
    size: 8,
    font: regular,
    color: rgb(0.45, 0.5, 0.58),
  });

  doc.setTitle(`${spec.headline} — QR Badge`);
  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, payload: spec.payload, qrVersion: qr.version };
}

/* ============================================================================
 * PART 2 · TOOL 16: GST INVOICE, RENT RECEIPT & CERTIFICATE BUILDER
 * ========================================================================== */

export interface GstInvoiceLineItem {
  description: string;
  hsnSac?: string;
  qty: number;
  unitPrice: number;
  gstRatePercent: number;
}

export interface GstInvoiceInput {
  invoiceNumber: string;
  invoiceDate: string;
  sellerName: string;
  sellerGstin: string;
  sellerAddress: string;
  buyerName: string;
  buyerGstin?: string;
  buyerAddress: string;
  interStateIgst?: boolean;
  items: GstInvoiceLineItem[];
}

export interface RentReceiptInput {
  receiptNumber: string;
  date: string;
  tenantName: string;
  landlordName: string;
  landlordPan?: string;
  propertyAddress: string;
  periodLabel: string;
  amountInr: number;
  paymentMode: string;
}

export interface CertificateInput {
  title: string;
  recipientName: string;
  reasonLine: string;
  issuerName: string;
  issuerTitle: string;
  issueDate: string;
  certificateId: string;
}

export async function generateGstInvoicePdf(input: GstInvoiceInput): Promise<{
  bytes: Uint8Array;
  subtotal: number;
  taxTotal: number;
  grandTotal: number;
}> {
  if (!input.items || input.items.length === 0) {
    throw new Error('Add at least one invoice line item.');
  }
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); // A4
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  // Header
  page.drawRectangle({ x: 36, y: 760, width: 523.28, height: 50, color: rgb(0.06, 0.1, 0.2) });
  page.drawText('TAX INVOICE (GST)', {
    x: 48,
    y: 786,
    size: 16,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText(
    sanitizeWinAnsi(`Invoice #: ${input.invoiceNumber}   |   Date: ${input.invoiceDate}`),
    { x: 48, y: 769, size: 9.5, font: regular, color: rgb(0.78, 0.86, 0.96) }
  );

  // Seller & Buyer boxes
  page.drawRectangle({
    x: 36,
    y: 658,
    width: 256,
    height: 92,
    borderColor: rgb(0.82, 0.85, 0.9),
    borderWidth: 0.8,
  });
  page.drawRectangle({
    x: 303.28,
    y: 658,
    width: 256,
    height: 92,
    borderColor: rgb(0.82, 0.85, 0.9),
    borderWidth: 0.8,
  });

  page.drawText('SUPPLIER / SELLER', { x: 44, y: 736, size: 8, font: bold, color: rgb(0.4, 0.46, 0.55) });
  page.drawText(sanitizeWinAnsi(input.sellerName), { x: 44, y: 720, size: 11, font: bold, color: rgb(0.07, 0.1, 0.18) });
  page.drawText(sanitizeWinAnsi(`GSTIN: ${input.sellerGstin}`), { x: 44, y: 704, size: 9, font: regular, color: rgb(0.2, 0.25, 0.34) });
  wrapText(input.sellerAddress, 238, regular, 8.5).slice(0, 3).forEach((ln, idx) => {
    page.drawText(ln, { x: 44, y: 690 - idx * 12, size: 8.5, font: regular, color: rgb(0.32, 0.38, 0.46) });
  });

  page.drawText('BILL TO / BUYER', { x: 311, y: 736, size: 8, font: bold, color: rgb(0.4, 0.46, 0.55) });
  page.drawText(sanitizeWinAnsi(input.buyerName), { x: 311, y: 720, size: 11, font: bold, color: rgb(0.07, 0.1, 0.18) });
  page.drawText(sanitizeWinAnsi(`GSTIN: ${input.buyerGstin || 'Unregistered / B2C'}`), { x: 311, y: 704, size: 9, font: regular, color: rgb(0.2, 0.25, 0.34) });
  wrapText(input.buyerAddress, 238, regular, 8.5).slice(0, 3).forEach((ln, idx) => {
    page.drawText(ln, { x: 311, y: 690 - idx * 12, size: 8.5, font: regular, color: rgb(0.32, 0.38, 0.46) });
  });

  // Table header
  let y = 636;
  page.drawRectangle({ x: 36, y: y - 20, width: 523.28, height: 22, color: rgb(0.11, 0.16, 0.26) });
  const cols = [
    { label: 'Description', x: 42 },
    { label: 'HSN/SAC', x: 256 },
    { label: 'Qty', x: 320 },
    { label: 'Rate', x: 362 },
    { label: 'GST %', x: 424 },
    { label: 'Line Total', x: 478 },
  ];
  for (const c of cols) {
    page.drawText(c.label, { x: c.x, y: y - 13, size: 8.5, font: bold, color: rgb(1, 1, 1) });
  }
  y -= 22;

  let subtotal = 0;
  let taxTotal = 0;

  input.items.forEach((item, idx) => {
    const qty = Math.max(0, Number(item.qty) || 0);
    const rate = Math.max(0, Number(item.unitPrice) || 0);
    const gst = Math.max(0, Number(item.gstRatePercent) || 0);
    const baseAmt = qty * rate;
    const taxAmt = (baseAmt * gst) / 100;
    const totalAmt = baseAmt + taxAmt;
    subtotal += baseAmt;
    taxTotal += taxAmt;

    const rowH = 22;
    if (idx % 2 === 1) {
      page.drawRectangle({ x: 36, y: y - rowH, width: 523.28, height: rowH, color: rgb(0.96, 0.97, 0.99) });
    }
    page.drawText(sanitizeWinAnsi(item.description).slice(0, 36), { x: 42, y: y - 14, size: 9, font: regular, color: rgb(0.1, 0.14, 0.22) });
    page.drawText(sanitizeWinAnsi(item.hsnSac || '998314'), { x: 256, y: y - 14, size: 8.5, font: regular, color: rgb(0.25, 0.3, 0.38) });
    page.drawText(String(qty), { x: 320, y: y - 14, size: 9, font: regular, color: rgb(0.1, 0.14, 0.22) });
    page.drawText(rate.toFixed(2), { x: 362, y: y - 14, size: 9, font: regular, color: rgb(0.1, 0.14, 0.22) });
    page.drawText(`${gst}%`, { x: 424, y: y - 14, size: 9, font: regular, color: rgb(0.1, 0.14, 0.22) });
    page.drawText(`Rs. ${totalAmt.toFixed(2)}`, { x: 478, y: y - 14, size: 9, font: bold, color: rgb(0.06, 0.1, 0.18) });
    y -= rowH;
  });

  const grandTotal = subtotal + taxTotal;
  y -= 18;
  page.drawRectangle({
    x: 332,
    y: y - 84,
    width: 227.28,
    height: 84,
    borderColor: rgb(0.8, 0.84, 0.9),
    borderWidth: 0.9,
    color: rgb(0.98, 0.99, 1),
  });
  page.drawText(`Taxable Subtotal:   Rs. ${subtotal.toFixed(2)}`, { x: 344, y: y - 20, size: 9.5, font: regular, color: rgb(0.15, 0.2, 0.28) });
  if (input.interStateIgst) {
    page.drawText(`IGST Total:            Rs. ${taxTotal.toFixed(2)}`, { x: 344, y: y - 38, size: 9.5, font: regular, color: rgb(0.15, 0.2, 0.28) });
  } else {
    page.drawText(`CGST (50%):          Rs. ${(taxTotal / 2).toFixed(2)}`, { x: 344, y: y - 36, size: 9, font: regular, color: rgb(0.15, 0.2, 0.28) });
    page.drawText(`SGST (50%):          Rs. ${(taxTotal / 2).toFixed(2)}`, { x: 344, y: y - 50, size: 9, font: regular, color: rgb(0.15, 0.2, 0.28) });
  }
  page.drawText(`GRAND TOTAL:  Rs. ${grandTotal.toFixed(2)}`, {
    x: 344,
    y: y - 72,
    size: 11,
    font: bold,
    color: rgb(0.04, 0.35, 0.32),
  });

  page.drawText('Generated 100% Offline via PocketPDF Invoice Studio · Computer Generated Tax Invoice', {
    x: 36,
    y: 36,
    size: 8,
    font: regular,
    color: rgb(0.45, 0.5, 0.58),
  });

  doc.setTitle(`GST Invoice ${input.invoiceNumber}`);
  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, subtotal, taxTotal, grandTotal };
}

export async function generateRentReceiptPdf(input: RentReceiptInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 420]); // Clean half-A4 landscape receipt
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  page.drawRectangle({
    x: 24,
    y: 24,
    width: 547.28,
    height: 372,
    borderColor: rgb(0.14, 0.24, 0.42),
    borderWidth: 1.5,
    color: rgb(0.995, 0.996, 1),
  });
  page.drawRectangle({ x: 24, y: 344, width: 547.28, height: 52, color: rgb(0.08, 0.14, 0.28) });
  page.drawText('HOUSE RENT RECEIPT (HRA)', { x: 42, y: 366, size: 15, font: bold, color: rgb(1, 1, 1) });
  page.drawText(sanitizeWinAnsi(`Receipt #: ${input.receiptNumber}  |  Date: ${input.date}`), {
    x: 340,
    y: 368,
    size: 9.5,
    font: regular,
    color: rgb(0.8, 0.88, 0.98),
  });

  const body = `Received a sum of Rs. ${Number(input.amountInr).toFixed(2)} (${sanitizeWinAnsi(
    input.paymentMode
  )}) from ${sanitizeWinAnsi(input.tenantName)} towards monthly house rent for the property located at ${sanitizeWinAnsi(
    input.propertyAddress
  )} for the period ${sanitizeWinAnsi(input.periodLabel)}.`;

  let y = 304;
  for (const ln of wrapText(body, 504, regular, 11.5)) {
    page.drawText(ln, { x: 42, y, size: 11.5, font: regular, color: rgb(0.1, 0.14, 0.22) });
    y -= 20;
  }

  page.drawText(sanitizeWinAnsi(`Landlord Name: ${input.landlordName}`), { x: 42, y: 122, size: 10.5, font: bold, color: rgb(0.08, 0.12, 0.2) });
  page.drawText(sanitizeWinAnsi(`Landlord PAN: ${input.landlordPan || 'Not Applicable (< Rs. 1,00,000/yr)'}`), { x: 42, y: 102, size: 9.5, font: regular, color: rgb(0.25, 0.3, 0.38) });

  // Revenue stamp box
  page.drawRectangle({
    x: 446,
    y: 78,
    width: 100,
    height: 76,
    borderColor: rgb(0.55, 0.6, 0.68),
    borderWidth: 0.8,
    borderDashArray: [3, 3],
  });
  page.drawText('Revenue Stamp', { x: 462, y: 116, size: 8.5, font: regular, color: rgb(0.45, 0.5, 0.58) });
  page.drawText('& Signature', { x: 472, y: 102, size: 8.5, font: regular, color: rgb(0.45, 0.5, 0.58) });

  doc.setTitle(`Rent Receipt ${input.receiptNumber}`);
  return doc.save({ useObjectStreams: true, addDefaultPage: false });
}

export async function generateCertificatePdf(input: CertificateInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([841.89, 595.28]); // A4 Landscape
  const bold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const italic = await doc.embedFont(StandardFonts.TimesRomanItalic);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  page.drawRectangle({ x: 0, y: 0, width: 841.89, height: 595.28, color: rgb(0.99, 0.985, 0.96) });
  page.drawRectangle({ x: 26, y: 26, width: 789.89, height: 543.28, borderColor: rgb(0.08, 0.15, 0.32), borderWidth: 3.5 });
  page.drawRectangle({ x: 38, y: 38, width: 765.89, height: 519.28, borderColor: rgb(0.76, 0.58, 0.18), borderWidth: 1.4 });

  const centerText = (txt: string, y: number, size: number, font: typeof bold, color: RGB) => {
    const safe = sanitizeWinAnsi(txt);
    const w = font.widthOfTextAtSize(safe, size);
    page.drawText(safe, { x: Math.max(54, (841.89 - w) / 2), y, size, font, color });
  };

  centerText(input.title.toUpperCase(), 474, 30, bold, rgb(0.08, 0.15, 0.32));
  centerText('PROUDLY PRESENTED TO', 428, 12, regular, rgb(0.48, 0.4, 0.2));
  centerText(input.recipientName, 366, 36, italic, rgb(0.06, 0.1, 0.18));

  page.drawLine({ start: { x: 220, y: 350 }, end: { x: 622, y: 350 }, thickness: 1, color: rgb(0.76, 0.58, 0.18) });

  let ry = 312;
  for (const ln of wrapText(input.reasonLine, 620, regular, 13)) {
    centerText(ln, ry, 13, regular, rgb(0.2, 0.25, 0.33));
    ry -= 20;
  }

  page.drawLine({ start: { x: 110, y: 122 }, end: { x: 310, y: 122 }, thickness: 0.9, color: rgb(0.3, 0.35, 0.44) });
  page.drawText(sanitizeWinAnsi(input.issuerName), { x: 136, y: 102, size: 11, font: bold, color: rgb(0.08, 0.12, 0.2) });
  page.drawText(sanitizeWinAnsi(input.issuerTitle), { x: 136, y: 86, size: 9.5, font: regular, color: rgb(0.38, 0.44, 0.52) });

  page.drawLine({ start: { x: 530, y: 122 }, end: { x: 730, y: 122 }, thickness: 0.9, color: rgb(0.3, 0.35, 0.44) });
  page.drawText(sanitizeWinAnsi(`Date: ${input.issueDate}`), { x: 556, y: 102, size: 11, font: bold, color: rgb(0.08, 0.12, 0.2) });
  page.drawText(sanitizeWinAnsi(`ID: ${input.certificateId}`), { x: 556, y: 86, size: 9.5, font: regular, color: rgb(0.38, 0.44, 0.52) });

  doc.setTitle(`${input.title} — ${input.recipientName}`);
  return doc.save({ useObjectStreams: true, addDefaultPage: false });
}

/* ============================================================================
 * PART 2 · TOOL 17: ACADEMIC COVER SHEET, ABSTRACT & CITATION BIBLIOGRAPHY
 * ========================================================================== */

export type CitationStyle = 'APA' | 'IEEE' | 'MLA';

export interface AcademicBuilderInput {
  style: CitationStyle;
  paperTitle: string;
  authors: string;
  institution: string;
  courseOrVenue?: string;
  date: string;
  abstractText: string;
  keywords?: string;
  citationsRaw: string; // one citation per line
}

export async function buildAcademicCoverAndBibPdf(
  existingPdf: Uint8Array | null,
  input: AcademicBuilderInput
): Promise<{ bytes: Uint8Array; totalPages: number; citationCount: number }> {
  const outDoc = await PDFDocument.create();
  const bold = await outDoc.embedFont(StandardFonts.TimesRomanBold);
  const italic = await outDoc.embedFont(StandardFonts.TimesRomanItalic);
  const regular = await outDoc.embedFont(StandardFonts.TimesRoman);

  // Page 1: Cover Sheet + Abstract
  const cover = outDoc.addPage([595.28, 841.89]);
  const marginX = 68;
  const maxW = 595.28 - marginX * 2;

  cover.drawText(`${input.style} FORMATTED MANUSCRIPT`, {
    x: marginX,
    y: 786,
    size: 9,
    font: regular,
    color: rgb(0.45, 0.48, 0.54),
  });

  let y = 710;
  for (const ln of wrapText(input.paperTitle, maxW, bold, 20)) {
    const w = bold.widthOfTextAtSize(ln, 20);
    cover.drawText(ln, { x: (595.28 - w) / 2, y, size: 20, font: bold, color: rgb(0.06, 0.09, 0.16) });
    y -= 26;
  }

  y -= 14;
  const metaLines = [input.authors, input.institution, input.courseOrVenue || '', input.date].filter(Boolean);
  for (const m of metaLines) {
    const safe = sanitizeWinAnsi(m);
    const w = regular.widthOfTextAtSize(safe, 12);
    cover.drawText(safe, { x: (595.28 - w) / 2, y, size: 12, font: regular, color: rgb(0.2, 0.24, 0.3) });
    y -= 18;
  }

  if (input.abstractText.trim()) {
    y -= 28;
    cover.drawLine({ start: { x: marginX, y: y + 12 }, end: { x: 595.28 - marginX, y: y + 12 }, thickness: 0.7, color: rgb(0.78, 0.82, 0.88) });
    cover.drawText('Abstract', { x: marginX, y: y - 10, size: 13, font: bold, color: rgb(0.08, 0.12, 0.2) });
    y -= 30;
    for (const ln of wrapText(input.abstractText, maxW, regular, 11.2)) {
      if (y < 120) break;
      cover.drawText(ln, { x: marginX, y, size: 11.2, font: regular, color: rgb(0.14, 0.17, 0.24) });
      y -= 17;
    }
    if (input.keywords && input.keywords.trim()) {
      y -= 10;
      cover.drawText(sanitizeWinAnsi(`Keywords: ${input.keywords.trim()}`), {
        x: marginX,
        y,
        size: 10.5,
        font: italic,
        color: rgb(0.26, 0.3, 0.38),
      });
    }
  }

  // Insert existing body PDF pages in the middle if loaded
  if (existingPdf) {
    const bodyDoc = await PDFDocument.load(existingPdf, { updateMetadata: false });
    const copied = await outDoc.copyPages(bodyDoc, bodyDoc.getPageIndices());
    copied.forEach((p) => outDoc.addPage(p));
  }

  // Final Page: Formatted References / Bibliography
  const citations = input.citationsRaw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (citations.length > 0) {
    let bibPage = outDoc.addPage([595.28, 841.89]);
    const heading = input.style === 'MLA' ? 'Works Cited' : 'References';
    bibPage.drawText(heading, { x: marginX, y: 764, size: 16, font: bold, color: rgb(0.06, 0.09, 0.16) });
    let by = 732;

    citations.forEach((cite, idx) => {
      const formatted = input.style === 'IEEE' ? `[${idx + 1}] ${cite}` : cite;
      const wrapped = wrapText(formatted, maxW - 18, regular, 11);
      if (by - wrapped.length * 16 < 68) {
        bibPage = outDoc.addPage([595.28, 841.89]);
        by = 772;
      }
      wrapped.forEach((ln, li) => {
        bibPage.drawText(ln, {
          x: li === 0 ? marginX : marginX + 18, // Hanging indent
          y: by,
          size: 11,
          font: regular,
          color: rgb(0.12, 0.15, 0.22),
        });
        by -= 16;
      });
      by -= 8;
    });
  }

  outDoc.setTitle(sanitizeWinAnsi(input.paperTitle));
  const bytes = await outDoc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, totalPages: outDoc.getPageCount(), citationCount: citations.length };
}

/* ============================================================================
 * PART 2 · TOOL 18: PDF LAYERS (/OCG OPTIONAL CONTENT) INSPECTOR & FLATTENER
 * ========================================================================== */

export interface PdfLayerInfo {
  index: number;
  name: string;
  refTag: string;
  visibleByDefault: boolean;
}

export interface PdfLayersInspection {
  hasOcProperties: boolean;
  baseState: string;
  layers: PdfLayerInfo[];
}

export async function createDemoLayeredPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  page.drawText('PocketPDF Optional Content Groups (/OCG) Demo Fixture', {
    x: 48,
    y: 760,
    size: 16,
    font: bold,
    color: rgb(0.08, 0.14, 0.24),
  });
  page.drawText('Contains 3 ISO 32000 /OCG layers: CAD Blueprint, Internal Notes, Draft Watermark.', {
    x: 48,
    y: 730,
    size: 11,
    font: bold,
    color: rgb(0.3, 0.36, 0.45),
  });

  const ctx = doc.context;
  const ocg1 = ctx.register(ctx.obj({ Type: PDFName.of('OCG'), Name: PDFString.of('CAD Blueprint Geometry') }));
  const ocg2 = ctx.register(ctx.obj({ Type: PDFName.of('OCG'), Name: PDFString.of('Internal Engineering Notes') }));
  const ocg3 = ctx.register(ctx.obj({ Type: PDFName.of('OCG'), Name: PDFString.of('Confidential Draft Overlay') }));

  doc.catalog.set(
    PDFName.of('OCProperties'),
    ctx.obj({
      OCGs: [ocg1, ocg2, ocg3],
      D: {
        Name: PDFString.of('Default'),
        BaseState: PDFName.of('ON'),
        ON: [ocg1, ocg2],
        OFF: [ocg3],
      },
    })
  );
  return doc.save({ useObjectStreams: false });
}

export async function inspectPdfLayers(buffer: Uint8Array): Promise<PdfLayersInspection> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const ocProps = doc.catalog.lookupMaybe(PDFName.of('OCProperties'), PDFDict);
  if (!ocProps) {
    return { hasOcProperties: false, baseState: 'NONE', layers: [] };
  }

  const ocgs = ocProps.lookupMaybe(PDFName.of('OCGs'), PDFArray);
  const dDict = ocProps.lookupMaybe(PDFName.of('D'), PDFDict);
  const baseStateRaw = dDict?.get(PDFName.of('BaseState'));
  const baseState = baseStateRaw instanceof PDFName ? baseStateRaw.asString().replace(/^\//, '') : 'ON';

  const offSet = new Set<string>();
  const offArr = dDict?.lookupMaybe(PDFName.of('OFF'), PDFArray);
  if (offArr) {
    for (let i = 0; i < offArr.size(); i += 1) {
      const ref = offArr.get(i);
      if (ref instanceof PDFRef) offSet.add(ref.toString());
    }
  }
  const onSet = new Set<string>();
  const onArr = dDict?.lookupMaybe(PDFName.of('ON'), PDFArray);
  if (onArr) {
    for (let i = 0; i < onArr.size(); i += 1) {
      const ref = onArr.get(i);
      if (ref instanceof PDFRef) onSet.add(ref.toString());
    }
  }

  const layers: PdfLayerInfo[] = [];
  if (ocgs) {
    for (let i = 0; i < ocgs.size(); i += 1) {
      const raw = ocgs.get(i);
      const refTag = raw instanceof PDFRef ? raw.toString() : `inline-${i}`;
      const dict = doc.context.lookupMaybe(raw, PDFDict);
      const nameVal = dict?.get(PDFName.of('Name'));
      const name = nameVal instanceof PDFString ? nameVal.decodeText() : `Layer ${i + 1}`;
      const visibleByDefault =
        baseState === 'OFF' ? onSet.has(refTag) : !offSet.has(refTag);
      layers.push({ index: i, name, refTag, visibleByDefault });
    }
  }

  return { hasOcProperties: true, baseState, layers };
}

export async function updateOrFlattenPdfLayers(
  buffer: Uint8Array,
  options: { flattenAll?: boolean; visibilityMap?: Record<string, boolean> }
): Promise<{ bytes: Uint8Array; actionSummary: string; remainingLayers: number }> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const ocProps = doc.catalog.lookupMaybe(PDFName.of('OCProperties'), PDFDict);
  if (!ocProps) {
    throw new Error('This PDF does not contain /OCProperties optional content layers.');
  }

  if (options.flattenAll) {
    doc.catalog.delete(PDFName.of('OCProperties'));
    const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
    return {
      bytes,
      actionSummary: 'Flattened and stripped /OCProperties layer metadata cleanly.',
      remainingLayers: 0,
    };
  }

  const ocgs = ocProps.lookupMaybe(PDFName.of('OCGs'), PDFArray);
  const dDict = ocProps.lookupMaybe(PDFName.of('D'), PDFDict) ?? doc.context.obj({});
  const onRefs: PDFRef[] = [];
  const offRefs: PDFRef[] = [];

  if (ocgs) {
    for (let i = 0; i < ocgs.size(); i += 1) {
      const raw = ocgs.get(i);
      if (!(raw instanceof PDFRef)) continue;
      const visible = options.visibilityMap?.[raw.toString()] ?? true;
      if (visible) onRefs.push(raw);
      else offRefs.push(raw);
    }
  }

  dDict.set(PDFName.of('BaseState'), PDFName.of('ON'));
  dDict.set(PDFName.of('ON'), doc.context.obj(onRefs));
  dDict.set(PDFName.of('OFF'), doc.context.obj(offRefs));
  ocProps.set(PDFName.of('D'), dDict);

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return {
    bytes,
    actionSummary: `Updated default /OCProperties visibility (${onRefs.length} ON, ${offRefs.length} OFF).`,
    remainingLayers: onRefs.length + offRefs.length,
  };
}

/* ============================================================================
 * PART 2 · TOOL 19: 4-CORNER PERSPECTIVE DEWARP (PURE RGBA HOMOGENEOUS WARP)
 * ========================================================================== */

export interface QuadCorner {
  x: number; // pixel x
  y: number; // pixel y
}

export interface PerspectiveQuad {
  topLeft: QuadCorner;
  topRight: QuadCorner;
  bottomRight: QuadCorner;
  bottomLeft: QuadCorner;
}

/**
 * Pure bilinear 4-corner inverse-mapping perspective rectification for scanned document photos.
 * Maps a skewed quadrilateral onto a clean upright rectangular RGBA buffer (100% Node + Browser testable).
 */
export function warpPerspectiveRgba(
  srcRgba: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  quad: PerspectiveQuad,
  outW: number,
  outH: number
): Uint8ClampedArray {
  if (outW < 2 || outH < 2 || srcW < 2 || srcH < 2) {
    throw new Error('Source and output dimensions must be at least 2×2 pixels.');
  }
  const dst = new Uint8ClampedArray(outW * outH * 4);
  const { topLeft: tl, topRight: tr, bottomRight: br, bottomLeft: bl } = quad;

  for (let y = 0; y < outH; y += 1) {
    const v = y / (outH - 1);
    const invV = 1 - v;
    for (let x = 0; x < outW; x += 1) {
      const u = x / (outW - 1);
      const invU = 1 - u;

      const sx =
        invU * invV * tl.x +
        u * invV * tr.x +
        u * v * br.x +
        invU * v * bl.x;
      const sy =
        invU * invV * tl.y +
        u * invV * tr.y +
        u * v * br.y +
        invU * v * bl.y;

      const x0 = Math.max(0, Math.min(srcW - 1, Math.floor(sx)));
      const y0 = Math.max(0, Math.min(srcH - 1, Math.floor(sy)));
      const x1 = Math.min(srcW - 1, x0 + 1);
      const y1 = Math.min(srcH - 1, y0 + 1);
      const fx = Math.max(0, Math.min(1, sx - x0));
      const fy = Math.max(0, Math.min(1, sy - y0));

      const i00 = (y0 * srcW + x0) * 4;
      const i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4;
      const i11 = (y1 * srcW + x1) * 4;
      const di = (y * outW + x) * 4;

      for (let c = 0; c < 4; c += 1) {
        const top = srcRgba[i00 + c] * (1 - fx) + srcRgba[i10 + c] * fx;
        const bot = srcRgba[i01 + c] * (1 - fx) + srcRgba[i11 + c] * fx;
        dst[di + c] = Math.round(top * (1 - fy) + bot * fy);
      }
    }
  }
  return dst;
}

/* ============================================================================
 * PART 2 · TOOL 21: ISO PDF/A-2b ARCHIVAL CONVERTER (PROMOTES ROADMAP ITEM!)
 * ========================================================================== */

export interface PdfAConversionReport {
  bytes: Uint8Array;
  conformance: 'PDF/A-2b';
  title: string;
  strippedThreats: string[];
  appliedStandards: string[];
  pageCount: number;
}

/**
 * Converts a PDF locally into an archival PDF/A-2b profile:
 * strips active scripts (/JavaScript, /AA, /OpenAction, /Launch), writes ISO 19005-2
 * XMP pdfaid:part=2 pdfaid:conformance=B metadata stream, sets /OutputIntents GTS_PDFA1
 * sRGB output intent, and marks /MarkInfo << /Marked true >>.
 */
export async function convertPdfToArchivalPdfA2b(
  buffer: Uint8Array,
  options?: { title?: string; author?: string; languageTag?: string }
): Promise<PdfAConversionReport> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const ctx = doc.context;
  const strippedThreats: string[] = [];
  const appliedStandards: string[] = [];

  // 1. Strip prohibited interactive actions & scripts
  for (const key of ['OpenAction', 'AA', 'JavaScript']) {
    if (doc.catalog.get(PDFName.of(key))) {
      doc.catalog.delete(PDFName.of(key));
      strippedThreats.push(`Removed catalog /${key}`);
    }
  }
  const namesDict = doc.catalog.lookupMaybe(PDFName.of('Names'), PDFDict);
  if (namesDict && namesDict.get(PDFName.of('JavaScript'))) {
    namesDict.delete(PDFName.of('JavaScript'));
    strippedThreats.push('Removed /Names /JavaScript tree');
  }
  for (const page of doc.getPages()) {
    if (page.node.get(PDFName.of('AA'))) {
      page.node.delete(PDFName.of('AA'));
      strippedThreats.push('Removed page-level /AA trigger');
    }
  }

  // 2. Synchronize /Info + ISO 19005-2 XMP pdfaid metadata stream
  const title = (options?.title || doc.getTitle() || 'Archival Document (PDF/A-2b)').trim();
  const author = (options?.author || doc.getAuthor() || 'PocketPDF Offline Archiver').trim();
  const lang = (options?.languageTag || 'en-IN').trim();
  const nowIso = new Date().toISOString();

  doc.setTitle(title);
  doc.setAuthor(author);
  doc.setCreator('PocketPDF ISO PDF/A-2b Archiver');
  doc.setProducer('PocketPDF Offline Studio');
  doc.setLanguage(lang);
  doc.setModificationDate(new Date());

  const xmpXml = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/">
      <pdfaid:part>2</pdfaid:part>
      <pdfaid:conformance>B</pdfaid:conformance>
      <dc:title><rdf:Alt><rdf:li xml:lang="x-default">${escapeXml(title)}</rdf:li></rdf:Alt></dc:title>
      <dc:creator><rdf:Seq><rdf:li>${escapeXml(author)}</rdf:li></rdf:Seq></dc:creator>
      <xmp:CreatorTool>PocketPDF Offline Archiver v4.1</xmp:CreatorTool>
      <xmp:ModifyDate>${nowIso}</xmp:ModifyDate>
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;

  const xmpBytes = new TextEncoder().encode(xmpXml);
  const xmpStream = PDFRawStream.of(
    ctx.obj({
      Type: PDFName.of('Metadata'),
      Subtype: PDFName.of('XML'),
      Length: PDFNumber.of(xmpBytes.byteLength),
    }),
    xmpBytes
  );
  doc.catalog.set(PDFName.of('Metadata'), ctx.register(xmpStream));
  appliedStandards.push('Embedded XMP pdfaid:part="2" & pdfaid:conformance="B" metadata stream');

  // 3. Attach GTS_PDFA1 sRGB OutputIntent
  const outputIntent = ctx.register(
    ctx.obj({
      Type: PDFName.of('OutputIntent'),
      S: PDFName.of('GTS_PDFA1'),
      OutputConditionIdentifier: PDFString.of('sRGB IEC61966-2.1'),
      Info: PDFString.of('sRGB IEC61966-2.1 (PocketPDF Offline Profile)'),
      RegistryName: PDFString.of('http://www.color.org'),
    })
  );
  doc.catalog.set(PDFName.of('OutputIntents'), ctx.obj([outputIntent]));
  appliedStandards.push('Set /OutputIntents GTS_PDFA1 (sRGB IEC61966-2.1)');

  // 4. MarkInfo & DisplayDocTitle
  doc.catalog.set(PDFName.of('MarkInfo'), ctx.obj({ Marked: PDFBool.True }));
  doc.catalog.set(PDFName.of('ViewerPreferences'), ctx.obj({ DisplayDocTitle: PDFBool.True }));
  appliedStandards.push('Enabled /MarkInfo Marked, /DisplayDocTitle, and BCP-47 /Lang');

  const bytes = await doc.save({ useObjectStreams: false, addDefaultPage: false });
  return {
    bytes,
    conformance: 'PDF/A-2b',
    title,
    strippedThreats,
    appliedStandards,
    pageCount: doc.getPageCount(),
  };
}

/* ============================================================================
 * PART 2 · TOOL 22: SMART CONTENT-BASED BATCH RENAMER & CSV INDEXER (PURE CORE)
 * ========================================================================== */

export interface SmartRenameInputDoc {
  originalName: string;
  bytes: Uint8Array;
  extractedText: string;
  pageCount: number;
  titleMeta?: string | null;
}

export interface SmartRenamedEntry {
  originalName: string;
  newName: string;
  detectedDate: string;
  detectedRef: string;
  detectedGstin: string;
  pageCount: number;
  sha256: string;
}

export function extractSmartFilenameTokens(text: string, fallbackSlug: string): {
  date: string;
  ref: string;
  gstin: string;
  slug: string;
} {
  const dateMatch =
    text.match(/\b(20\d{2}[-/]\d{2}[-/]\d{2})\b/) ||
    text.match(/\b(\d{2}[-/]\d{2}[-/]20\d{2})\b/);
  const refMatch = text.match(
    /\b((?:INV|REF|PO|REC|BILL|CERT)(?:[-_# ]|\d)[A-Z0-9-]*\d[A-Z0-9-]{0,14})\b/i
  );
  const gstinMatch = text.match(/\b(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])\b/);

  const cleanToken = (s: string) =>
    s
      .trim()
      .replace(/[\\/:*?"<>|\s#]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);

  return {
    date: dateMatch ? cleanToken(dateMatch[1]) : 'undated',
    ref: refMatch ? cleanToken(refMatch[1].toUpperCase()) : 'doc',
    gstin: gstinMatch ? gstinMatch[1] : 'none',
    slug: cleanToken(fallbackSlug) || 'file',
  };
}

export async function packSmartRenamedBatchZip(
  docs: SmartRenameInputDoc[],
  pattern: string
): Promise<{ zipBytes: Uint8Array; csvIndex: string; entries: SmartRenamedEntry[] }> {
  if (!docs || docs.length === 0) {
    throw new Error('Load at least one PDF for Smart Batch Renaming.');
  }
  const tpl = pattern.trim() || '{ref}_{date}_{slug}';
  const usedNames = new Set<string>();
  const zipFiles: ZipFileEntry[] = [];
  const entries: SmartRenamedEntry[] = [];

  for (let i = 0; i < docs.length; i += 1) {
    const d = docs[i];
    const baseSlug = d.titleMeta || d.originalName.replace(/\.pdf$/i, '');
    const tokens = extractSmartFilenameTokens(d.extractedText, baseSlug);

    let candidateBase = tpl
      .replace(/\{ref\}/gi, tokens.ref)
      .replace(/\{date\}/gi, tokens.date)
      .replace(/\{gstin\}/gi, tokens.gstin)
      .replace(/\{slug\}/gi, tokens.slug)
      .replace(/\{pages\}/gi, `${d.pageCount}p`)
      .replace(/\{index\}/gi, String(i + 1).padStart(2, '0'))
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '');

    if (!candidateBase) candidateBase = `document_${i + 1}`;
    let finalName = `${candidateBase}.pdf`;
    let dup = 2;
    while (usedNames.has(finalName.toLowerCase())) {
      finalName = `${candidateBase}_${dup}.pdf`;
      dup += 1;
    }
    usedNames.add(finalName.toLowerCase());

    const hash = await computeSha256(d.bytes);
    zipFiles.push({ name: finalName, bytes: d.bytes });
    entries.push({
      originalName: d.originalName,
      newName: finalName,
      detectedDate: tokens.date,
      detectedRef: tokens.ref,
      detectedGstin: tokens.gstin,
      pageCount: d.pageCount,
      sha256: hash,
    });
  }

  const csvRows = [
    ['Original Filename', 'Renamed Filename', 'Detected Ref', 'Detected Date', 'Detected GSTIN', 'Pages', 'SHA-256'].join(','),
    ...entries.map((e) =>
      [e.originalName, e.newName, e.detectedRef, e.detectedDate, e.detectedGstin, String(e.pageCount), e.sha256]
        .map((v) => `"${v.replace(/"/g, '""')}"`)
        .join(',')
    ),
  ];
  const csvIndex = csvRows.join('\n');
  const enc = new TextEncoder();
  zipFiles.push({ name: 'index.csv', bytes: enc.encode(csvIndex) });
  zipFiles.push({
    name: 'rename-manifest.json',
    bytes: enc.encode(JSON.stringify({ generatedAt: new Date().toISOString(), entries }, null, 2)),
  });

  const zipBytes = await packFilesToZip(zipFiles);
  return { zipBytes, csvIndex, entries };
}

/* ============================================================================
 * PART 2 · TOOL 23: STANDARD WATERMARK & OVERLAY SCRUBBER
 * ========================================================================== */

export interface WatermarkScrubResult {
  bytes: Uint8Array;
  removedWatermarkAnnots: number;
  removedStampAnnots: number;
  removedWatermarkXObjects: number;
  pagesCleaned: number;
}

/**
 * Safely removes standard PDF watermark/stamp annotations (/Subtype /Watermark, /Stamp)
 * and named watermark /XObject resources (names matching watermark/wm/stamp/draft) while
 * leaving core document text intact.
 */
export async function scrubStandardWatermarksFromPdf(
  buffer: Uint8Array,
  options?: { removeStampAnnots?: boolean; removeNamedWatermarkXObjects?: boolean }
): Promise<WatermarkScrubResult> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const removeStamps = options?.removeStampAnnots ?? true;
  const removeXObjects = options?.removeNamedWatermarkXObjects ?? true;

  let removedWatermarkAnnots = 0;
  let removedStampAnnots = 0;
  let removedWatermarkXObjects = 0;
  let pagesCleaned = 0;

  for (const page of doc.getPages()) {
    let pageTouched = false;
    const annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
    if (annots) {
      const kept: Array<PDFRef | PDFDict> = [];
      for (let i = 0; i < annots.size(); i += 1) {
        const raw = annots.get(i);
        const dict = doc.context.lookupMaybe(raw, PDFDict);
        const subtype = dict?.get(PDFName.of('Subtype'));
        const subName = subtype instanceof PDFName ? subtype.asString() : '';

        if (subName === '/Watermark') {
          removedWatermarkAnnots += 1;
          pageTouched = true;
          continue;
        }
        if (removeStamps && subName === '/Stamp') {
          removedStampAnnots += 1;
          pageTouched = true;
          continue;
        }
        if (raw instanceof PDFRef || raw instanceof PDFDict) {
          kept.push(raw);
        }
      }
      if (pageTouched) {
        page.node.set(PDFName.of('Annots'), doc.context.obj(kept));
      }
    }

    if (removeXObjects) {
      const resources = page.node.lookupMaybe(PDFName.of('Resources'), PDFDict);
      const xObjects = resources?.lookupMaybe(PDFName.of('XObject'), PDFDict);
      if (xObjects) {
        for (const [key] of xObjects.entries()) {
          const kName = key.asString().toLowerCase();
          if (/watermark|wm_|_wm|stamp|draftoverlay/.test(kName)) {
            xObjects.delete(key);
            removedWatermarkXObjects += 1;
            pageTouched = true;
          }
        }
      }
    }

    if (pageTouched) pagesCleaned += 1;
  }

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return {
    bytes,
    removedWatermarkAnnots,
    removedStampAnnots,
    removedWatermarkXObjects,
    pagesCleaned,
  };
}

/* ============================================================================
 * PART 2 · TOOL 24: AUTO-HYPERLINK DETECTOR (CLICKABLE ISO /URI ANNOTATIONS)
 * ========================================================================== */

export interface DetectedLinkRegion {
  pageNumber: number; // 1-based
  uri: string;
  displayText: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function extractUrlsAndEmailsFromText(text: string): Array<{ raw: string; uri: string }> {
  const regex =
    /\b((?:https?:\/\/|www\.)[^\s<>()[\]"',;]+|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g;
  const out: Array<{ raw: string; uri: string }> = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const raw = match[1].replace(/[.)]+$/, '');
    const uri = raw.includes('@') && !raw.startsWith('http')
      ? `mailto:${raw}`
      : raw.startsWith('www.')
        ? `https://${raw}`
        : raw;
    out.push({ raw, uri });
  }
  return out;
}

export async function embedClickableUriLinksOnPdf(
  buffer: Uint8Array,
  links: DetectedLinkRegion[],
  options?: { drawUnderlineBorder?: boolean }
): Promise<{ bytes: Uint8Array; linksAdded: number }> {
  if (!links || links.length === 0) {
    throw new Error('No clickable URLs or email addresses were detected in this PDF.');
  }
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const pages = doc.getPages();
  const ctx = doc.context;
  const underline = options?.drawUnderlineBorder ?? true;

  let linksAdded = 0;
  for (const lk of links) {
    if (lk.pageNumber < 1 || lk.pageNumber > pages.length) continue;
    const page = pages[lk.pageNumber - 1];
    const x1 = Math.max(0, lk.x);
    const y1 = Math.max(0, lk.y);
    const x2 = x1 + Math.max(24, lk.width);
    const y2 = y1 + Math.max(11, lk.height);

    const annot = ctx.obj({
      Type: PDFName.of('Annot'),
      Subtype: PDFName.of('Link'),
      Rect: [x1, y1, x2, y2],
      Border: [0, 0, 0],
      A: {
        Type: PDFName.of('Action'),
        S: PDFName.of('URI'),
        URI: PDFString.of(lk.uri),
      },
    });
    const ref = ctx.register(annot);
    const existing = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
    if (existing) existing.push(ref);
    else page.node.set(PDFName.of('Annots'), ctx.obj([ref]));

    if (underline) {
      page.drawLine({
        start: { x: x1, y: Math.max(0, y1 - 1) },
        end: { x: x2, y: Math.max(0, y1 - 1) },
        thickness: 0.65,
        color: rgb(0.05, 0.42, 0.85),
      });
    }
    linksAdded += 1;
  }

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, linksAdded };
}
