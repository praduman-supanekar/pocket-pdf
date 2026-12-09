import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb } from 'pdf-lib';

export type UnicodeStampPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'
  | 'center';

export interface UnicodeStampOptions {
  text: string;
  fontBytes: Uint8Array;
  fontSize?: number;
  position?: UnicodeStampPosition;
  opacity?: number;
  pageIndices?: number[];
  colorHex?: string;
}

export function isValidFontBytes(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 12) return false;
  const b0 = bytes[0];
  const b1 = bytes[1];
  const b2 = bytes[2];
  const b3 = bytes[3];
  // TrueType (00 01 00 00), OpenType CFF ('OTTO'), Apple TrueType ('true'), TrueType Collection ('ttcf')
  const isTtf = b0 === 0x00 && b1 === 0x01 && b2 === 0x00 && b3 === 0x00;
  const isOtf = b0 === 0x4f && b1 === 0x54 && b2 === 0x54 && b3 === 0x4f;
  const isAppleTtf = b0 === 0x74 && b1 === 0x72 && b2 === 0x75 && b3 === 0x65;
  const isTtc = b0 === 0x74 && b1 === 0x74 && b2 === 0x63 && b3 === 0x66;
  return isTtf || isOtf || isAppleTtf || isTtc;
}

function parseHexColor(hex?: string): { r: number; g: number; b: number } {
  if (!hex || !/^#?[0-9a-fA-F]{6}$/.test(hex)) {
    return { r: 0.08, g: 0.14, b: 0.28 };
  }
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  return {
    r: parseInt(clean.slice(0, 2), 16) / 255,
    g: parseInt(clean.slice(2, 4), 16) / 255,
    b: parseInt(clean.slice(4, 6), 16) / 255,
  };
}

/**
 * Stamps arbitrary Unicode text (Devanagari / Hindi / Marathi / Tamil / CJK / Greek / Cyrillic)
 * into a PDF using @pdf-lib/fontkit with automatic font subsetting.
 */
export async function stampUnicodeText(
  pdfBytes: Uint8Array,
  options: UnicodeStampOptions
): Promise<Uint8Array> {
  const cleanText = options.text.trim();
  if (!cleanText) {
    throw new Error('Enter Unicode text to stamp onto the PDF.');
  }
  if (!isValidFontBytes(options.fontBytes)) {
    throw new Error('Please upload a valid .ttf or .otf font file.');
  }

  const pdfDoc = await PDFDocument.load(pdfBytes, { updateMetadata: false });
  pdfDoc.registerFontkit(fontkit);

  const customFont = await pdfDoc.embedFont(options.fontBytes, { subset: true });
  const fontSize = Math.max(8, Math.min(72, options.fontSize ?? 16));
  const opacity = Math.max(0.05, Math.min(1, options.opacity ?? 0.92));
  const position = options.position ?? 'top-center';
  const { r, g, b } = parseHexColor(options.colorHex);
  const pages = pdfDoc.getPages();

  const targets =
    options.pageIndices && options.pageIndices.length > 0
      ? options.pageIndices.filter((i) => i >= 0 && i < pages.length)
      : pages.map((_, i) => i);

  const margin = 36;

  for (const idx of targets) {
    const page = pages[idx];
    const { width, height } = page.getSize();
    const textWidth = customFont.widthOfTextAtSize(cleanText, fontSize);
    const textHeight = customFont.heightAtSize(fontSize);

    let x = margin;
    let y = height - margin - textHeight;

    if (position.endsWith('center')) {
      x = Math.max(margin, (width - textWidth) / 2);
    } else if (position.endsWith('right')) {
      x = Math.max(margin, width - margin - textWidth);
    }

    if (position.startsWith('bottom')) {
      y = margin;
    } else if (position === 'center') {
      x = Math.max(margin, (width - textWidth) / 2);
      y = (height - textHeight) / 2;
    }

    page.drawText(cleanText, {
      x,
      y,
      size: fontSize,
      font: customFont,
      color: rgb(r, g, b),
      opacity,
    });
  }

  return pdfDoc.save({ useObjectStreams: true });
}
