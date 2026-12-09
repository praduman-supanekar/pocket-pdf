import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRef,
  PDFString,
  StandardFonts,
  degrees,
  rgb,
} from 'pdf-lib';
import { PAGE_SIZE_PRESETS, type PageSizePreset } from './pdfEngineV2';

// ============================================================================
// 1. Visual Page Organizer Engine (Atomic Reorder + Rotate + Duplicate + Blank + Delete)
// ============================================================================

export interface VisualPagePlanItem {
  /** 0-based source page index, or -1 to insert a blank page */
  sourceIndex: number;
  /** Additional clockwise rotation in degrees (0, 90, 180, 270) */
  rotationDelta?: 0 | 90 | 180 | 270;
  /** Optional page size for blank pages (defaults to A4 or first page size) */
  blankSize?: { width: number; height: number };
}

export interface VisualPagePlanResult {
  bytes: Uint8Array;
  outputPageCount: number;
  blankPagesAdded: number;
  rotatedPagesCount: number;
}

/**
 * Rebuilds a PDF in one atomic pass from a visual organizer plan supporting
 * reordering, page duplication, selective deletion, individual rotation, and blank page insertion.
 */
export async function applyVisualPagePlan(
  buffer: Uint8Array,
  plan: VisualPagePlanItem[]
): Promise<VisualPagePlanResult> {
  if (!plan || plan.length === 0) {
    throw new Error('Page plan must contain at least one page.');
  }

  const src = await PDFDocument.load(buffer, { updateMetadata: false });
  const totalSrcPages = src.getPageCount();
  const defaultSize =
    totalSrcPages > 0 ? src.getPage(0).getSize() : PAGE_SIZE_PRESETS.A4;

  const out = await PDFDocument.create();
  let blankPagesAdded = 0;
  let rotatedPagesCount = 0;

  for (const item of plan) {
    if (item.sourceIndex === -1) {
      const dim = item.blankSize ?? defaultSize;
      out.addPage([dim.width, dim.height]);
      blankPagesAdded += 1;
      continue;
    }

    if (
      !Number.isInteger(item.sourceIndex) ||
      item.sourceIndex < 0 ||
      item.sourceIndex >= totalSrcPages
    ) {
      throw new Error(
        `Invalid source page index ${item.sourceIndex + 1} (document has ${totalSrcPages} pages).`
      );
    }

    const [copied] = await out.copyPages(src, [item.sourceIndex]);
    const rot = ((item.rotationDelta ?? 0) % 360 + 360) % 360;
    if (rot !== 0) {
      const currentAngle = copied.getRotation().angle;
      copied.setRotation(degrees((currentAngle + rot) % 360));
      rotatedPagesCount += 1;
    }
    out.addPage(copied);
  }

  const bytes = await out.save({ useObjectStreams: true, addDefaultPage: false });
  return {
    bytes,
    outputPageCount: out.getPageCount(),
    blankPagesAdded,
    rotatedPagesCount,
  };
}

// ============================================================================
// 2. ISO 32000 PDF Bookmarks / Outlines Inspector & Writer
// ============================================================================

export interface PdfBookmarkEntry {
  title: string;
  /** 1-based target page number */
  pageNumber: number;
}

function decodePdfTextObj(obj: unknown): string {
  if (obj instanceof PDFHexString) {
    return obj.decodeText();
  }
  if (obj instanceof PDFString) {
    return obj.decodeText();
  }
  return '';
}

/**
 * Inspects top-level and nested PDF /Outlines bookmarks and resolves their target 1-based page numbers.
 */
export async function inspectPdfBookmarks(buffer: Uint8Array): Promise<PdfBookmarkEntry[]> {
  const doc = await PDFDocument.load(buffer, {
    ignoreEncryption: true,
    updateMetadata: false,
  });

  const pageRefToNum = new Map<string, number>();
  doc.getPages().forEach((p, idx) => {
    pageRefToNum.set(p.ref.toString(), idx + 1);
  });

  const outlinesObj = doc.catalog.lookup(PDFName.of('Outlines'));
  if (!(outlinesObj instanceof PDFDict)) {
    return [];
  }

  const results: PdfBookmarkEntry[] = [];
  const visited = new Set<string>();

  const walkLevel = (firstRef: unknown) => {
    let cursor: unknown = firstRef;
    let guard = 0;
    while (cursor instanceof PDFRef && guard < 1000) {
      guard += 1;
      const key = cursor.toString();
      if (visited.has(key)) break;
      visited.add(key);

      const node = doc.context.lookup(cursor);
      if (!(node instanceof PDFDict)) break;

      const title = decodePdfTextObj(node.lookup(PDFName.of('Title'))).trim();
      let pageNumber = 1;

      const destObj = node.lookup(PDFName.of('Dest'));
      if (destObj instanceof PDFArray && destObj.size() > 0) {
        const firstDest = destObj.get(0);
        if (firstDest instanceof PDFRef) {
          pageNumber = pageRefToNum.get(firstDest.toString()) ?? 1;
        }
      } else {
        const actionObj = node.lookup(PDFName.of('A'));
        if (actionObj instanceof PDFDict) {
          const actionDest = actionObj.lookup(PDFName.of('D'));
          if (actionDest instanceof PDFArray && actionDest.size() > 0) {
            const targetRef = actionDest.get(0);
            if (targetRef instanceof PDFRef) {
              pageNumber = pageRefToNum.get(targetRef.toString()) ?? 1;
            }
          }
        }
      }

      if (title) {
        results.push({ title, pageNumber });
      }

      const childFirst = node.get(PDFName.of('First'));
      if (childFirst instanceof PDFRef) {
        walkLevel(childFirst);
      }

      cursor = node.get(PDFName.of('Next'));
    }
  };

  walkLevel(outlinesObj.get(PDFName.of('First')));
  return results;
}

/**
 * Writes a standards-compliant ISO 32000 /Outlines bookmark tree onto the PDF catalog.
 * Passing an empty array clears existing bookmarks cleanly.
 */
export async function setPdfBookmarks(
  buffer: Uint8Array,
  bookmarks: PdfBookmarkEntry[]
): Promise<{ bytes: Uint8Array; bookmarkCount: number }> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const pages = doc.getPages();
  const totalPages = pages.length;

  const valid = bookmarks
    .map((b) => ({
      title: b.title.trim(),
      pageNumber: Math.min(Math.max(1, Math.floor(b.pageNumber || 1)), Math.max(1, totalPages)),
    }))
    .filter((b) => b.title.length > 0);

  if (valid.length === 0) {
    doc.catalog.delete(PDFName.of('Outlines'));
    const bytes = await doc.save({ useObjectStreams: true });
    return { bytes, bookmarkCount: 0 };
  }

  const ctx = doc.context;
  const outlineRootRef = ctx.nextRef();
  const itemRefs = valid.map(() => ctx.nextRef());

  valid.forEach((entry, idx) => {
    const targetPage = pages[entry.pageNumber - 1];
    const destArray = ctx.obj([targetPage.ref, PDFName.of('Fit')]);
    const itemDict = ctx.obj({
      Title: PDFHexString.fromText(entry.title),
      Parent: outlineRootRef,
      Dest: destArray,
    });
    if (idx > 0) {
      itemDict.set(PDFName.of('Prev'), itemRefs[idx - 1]);
    }
    if (idx < valid.length - 1) {
      itemDict.set(PDFName.of('Next'), itemRefs[idx + 1]);
    }
    ctx.assign(itemRefs[idx], itemDict);
  });

  const outlineRoot = ctx.obj({
    Type: PDFName.of('Outlines'),
    First: itemRefs[0],
    Last: itemRefs[itemRefs.length - 1],
    Count: PDFNumber.of(valid.length),
  });
  ctx.assign(outlineRootRef, outlineRoot);
  doc.catalog.set(PDFName.of('Outlines'), outlineRootRef);
  doc.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));

  const bytes = await doc.save({ useObjectStreams: true });
  return { bytes, bookmarkCount: valid.length };
}

// ============================================================================
// 3. Annotations, Comments & External Hyperlink Inspector / Stripper / Stamper
// ============================================================================

export interface PdfAnnotationItem {
  pageNumber: number;
  subtype: string;
  contents: string | null;
  author: string | null;
  uri: string | null;
}

export interface PdfAnnotationsReport {
  totalAnnotations: number;
  externalLinksCount: number;
  commentMarkupCount: number;
  widgetCount: number;
  items: PdfAnnotationItem[];
}

export async function inspectPdfAnnotations(buffer: Uint8Array): Promise<PdfAnnotationsReport> {
  const doc = await PDFDocument.load(buffer, {
    ignoreEncryption: true,
    updateMetadata: false,
  });

  const items: PdfAnnotationItem[] = [];
  let externalLinksCount = 0;
  let commentMarkupCount = 0;
  let widgetCount = 0;

  doc.getPages().forEach((page, pageIdx) => {
    const annots = page.node.lookup(PDFName.of('Annots'));
    if (!(annots instanceof PDFArray)) return;

    for (let i = 0; i < annots.size(); i += 1) {
      const annotObj = doc.context.lookup(annots.get(i));
      if (!(annotObj instanceof PDFDict)) continue;

      const subtypeRaw = annotObj.get(PDFName.of('Subtype'))?.toString() ?? '/Unknown';
      const subtype = subtypeRaw.replace(/^\//, '');
      const contents = decodePdfTextObj(annotObj.lookup(PDFName.of('Contents'))).trim() || null;
      const author = decodePdfTextObj(annotObj.lookup(PDFName.of('T'))).trim() || null;

      let uri: string | null = null;
      const action = annotObj.lookup(PDFName.of('A'));
      if (action instanceof PDFDict) {
        const uriVal = decodePdfTextObj(action.lookup(PDFName.of('URI'))).trim();
        if (uriVal) uri = uriVal;
      }

      if (subtype === 'Link' && uri) externalLinksCount += 1;
      else if (subtype === 'Widget') widgetCount += 1;
      else commentMarkupCount += 1;

      items.push({
        pageNumber: pageIdx + 1,
        subtype,
        contents,
        author,
        uri,
      });
    }
  });

  return {
    totalAnnotations: items.length,
    externalLinksCount,
    commentMarkupCount,
    widgetCount,
    items,
  };
}

export interface StripAnnotationsOptions {
  stripCommentsAndMarkup?: boolean;
  stripExternalLinks?: boolean;
  preserveFormWidgets?: boolean;
}

export async function stripPdfAnnotations(
  buffer: Uint8Array,
  options: StripAnnotationsOptions = {}
): Promise<{ bytes: Uint8Array; removedCount: number; remainingCount: number }> {
  const stripComments = options.stripCommentsAndMarkup ?? true;
  const stripLinks = options.stripExternalLinks ?? true;
  const preserveWidgets = options.preserveFormWidgets ?? true;

  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  let removedCount = 0;
  let remainingCount = 0;

  for (const page of doc.getPages()) {
    const annots = page.node.lookup(PDFName.of('Annots'));
    if (!(annots instanceof PDFArray)) continue;

    const kept: Array<ReturnType<PDFArray['get']>> = [];
    for (let i = 0; i < annots.size(); i += 1) {
      const entry = annots.get(i);
      const annotObj = doc.context.lookup(entry);
      if (!(annotObj instanceof PDFDict)) {
        removedCount += 1;
        continue;
      }
      const subtype = (annotObj.get(PDFName.of('Subtype'))?.toString() ?? '').replace(/^\//, '');
      if (subtype === 'Widget' && preserveWidgets) {
        kept.push(entry);
        continue;
      }
      if (subtype === 'Link') {
        if (stripLinks) {
          removedCount += 1;
          continue;
        }
        kept.push(entry);
        continue;
      }
      if (stripComments) {
        removedCount += 1;
      } else {
        kept.push(entry);
      }
    }

    if (kept.length === 0) {
      page.node.delete(PDFName.of('Annots'));
    } else {
      const nextArr = doc.context.obj(kept);
      page.node.set(PDFName.of('Annots'), nextArr);
      remainingCount += kept.length;
    }
  }

  const bytes = await doc.save({ useObjectStreams: true });
  return { bytes, removedCount, remainingCount };
}

export interface AddStickyNoteOptions {
  pageNumber: number;
  title: string;
  contents: string;
  x?: number;
  y?: number;
  /** Optional external link annotation to test URI inspection */
  uri?: string;
}

/**
 * Adds a real ISO 32000 Sticky Note (/Text) or external Hyperlink (/Link) annotation to a PDF page.
 */
export async function addPdfAnnotation(
  buffer: Uint8Array,
  options: AddStickyNoteOptions
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const pages = doc.getPages();
  if (pages.length === 0) throw new Error('PDF has no pages.');
  const safeIdx = Math.min(Math.max(0, Math.floor((options.pageNumber || 1) - 1)), pages.length - 1);
  const page = pages[safeIdx];
  const { width, height } = page.getSize();
  const x = options.x ?? Math.max(48, width - 90);
  const y = options.y ?? Math.max(48, height - 90);

  const ctx = doc.context;
  const annotDict = options.uri
    ? ctx.obj({
        Type: PDFName.of('Annot'),
        Subtype: PDFName.of('Link'),
        Rect: [x, y, x + 120, y + 22],
        Border: [0, 0, 0],
        A: ctx.obj({
          Type: PDFName.of('Action'),
          S: PDFName.of('URI'),
          URI: PDFString.of(options.uri.trim()),
        }),
      })
    : ctx.obj({
        Type: PDFName.of('Annot'),
        Subtype: PDFName.of('Text'),
        Rect: [x, y, x + 24, y + 24],
        T: PDFHexString.fromText(options.title.trim() || 'Reviewer'),
        Contents: PDFHexString.fromText(options.contents.trim() || 'Review note'),
        Name: PDFName.of('Comment'),
        C: [0, 0.85, 1],
      });

  const annotRef = ctx.register(annotDict);
  const existing = page.node.lookup(PDFName.of('Annots'));
  if (existing instanceof PDFArray) {
    existing.push(annotRef);
  } else {
    page.node.set(PDFName.of('Annots'), ctx.obj([annotRef]));
  }

  return doc.save({ useObjectStreams: true });
}

// ============================================================================
// 4. Offline Markdown / Plain Text → Styled Multi-Page Vector PDF Generator
// ============================================================================

export interface MarkdownToPdfOptions {
  title?: string;
  pageSize?: PageSizePreset;
  theme?: 'clean-light' | 'executive-slate';
  includePageNumbers?: boolean;
  includeBookmarks?: boolean;
}

export interface MarkdownToPdfResult {
  bytes: Uint8Array;
  pageCount: number;
  headingsIndexed: number;
}

function sanitizeWinAnsi(text: string): string {
  return text
    .replace(/\u2014|\u2013/g, '-')
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u2022/g, '*')
    .replace(/\u2192/g, '->')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u20B9/g, 'Rs.')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '?');
}

function wrapTextLines(
  text: string,
  maxWidth: number,
  measure: (s: string) => number
): string[] {
  const clean = sanitizeWinAnsi(text).trim();
  if (!clean) return [''];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (measure(candidate) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (measure(word) <= maxWidth) {
        current = word;
      } else {
        // Hard-break overly long tokens (e.g. URLs/hashes)
        let chunk = '';
        for (const ch of word) {
          if (measure(chunk + ch) > maxWidth && chunk) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        current = chunk;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Converts Markdown (headings, bullets, numbered lists, quotes, code fences, dividers, paragraphs)
 * into a crisp, multi-page vector PDF 100% offline with automatic pagination and optional /Outlines bookmarks.
 */
export async function convertMarkdownToPdf(
  markdown: string,
  options: MarkdownToPdfOptions = {}
): Promise<MarkdownToPdfResult> {
  const source = markdown.replace(/\r\n/g, '\n').trim();
  if (!source) {
    throw new Error('Markdown content cannot be empty.');
  }

  const preset = PAGE_SIZE_PRESETS[options.pageSize ?? 'A4'] ?? PAGE_SIZE_PRESETS.A4;
  const pageW = preset.width;
  const pageH = preset.height;
  const marginX = 50;
  const marginTop = 56;
  const marginBottom = 52;
  const contentW = pageW - marginX * 2;
  const isSlate = options.theme === 'executive-slate';

  const doc = await PDFDocument.create();
  if (options.title?.trim()) {
    doc.setTitle(sanitizeWinAnsi(options.title.trim()));
  }
  doc.setCreator('PocketPDF Offline Markdown Studio');
  doc.setProducer('PocketPDF v3.1 (100% Local)');

  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const italic = await doc.embedFont(StandardFonts.HelveticaOblique);
  const mono = await doc.embedFont(StandardFonts.Courier);

  const palette = isSlate
    ? {
        bg: rgb(0.97, 0.98, 0.99),
        accent: rgb(0.03, 0.45, 0.62),
        heading: rgb(0.05, 0.09, 0.17),
        body: rgb(0.16, 0.21, 0.3),
        muted: rgb(0.4, 0.46, 0.56),
        codeBg: rgb(0.92, 0.94, 0.97),
        quoteBg: rgb(0.92, 0.96, 0.98),
        rule: rgb(0.82, 0.86, 0.91),
      }
    : {
        bg: rgb(1, 1, 1),
        accent: rgb(0.02, 0.55, 0.72),
        heading: rgb(0.07, 0.1, 0.16),
        body: rgb(0.18, 0.22, 0.28),
        muted: rgb(0.45, 0.5, 0.58),
        codeBg: rgb(0.95, 0.96, 0.98),
        quoteBg: rgb(0.95, 0.98, 0.99),
        rule: rgb(0.86, 0.89, 0.93),
      };

  const headings: PdfBookmarkEntry[] = [];
  let page = doc.addPage([pageW, pageH]);
  let pageNum = 1;
  let cursorY = pageH - marginTop;

  const paintPageChrome = (p: typeof page, isFirst: boolean) => {
    if (isSlate) {
      p.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: palette.bg });
    }
    p.drawRectangle({
      x: marginX,
      y: pageH - 28,
      width: contentW,
      height: isFirst ? 3 : 1,
      color: isFirst ? palette.accent : palette.rule,
    });
  };
  paintPageChrome(page, true);

  const ensureSpace = (neededHeight: number) => {
    if (cursorY - neededHeight < marginBottom) {
      page = doc.addPage([pageW, pageH]);
      pageNum += 1;
      paintPageChrome(page, false);
      cursorY = pageH - marginTop;
    }
  };

  const rawLines = source.split('\n');
  let inCodeBlock = false;
  let codeLines: string[] = [];

  const flushCodeBlock = () => {
    if (codeLines.length === 0) return;
    const fontSize = 9;
    const lineH = 13.5;
    const wrapped: string[] = [];
    for (const cl of codeLines) {
      const cleanLine = sanitizeWinAnsi(cl);
      if (!cleanLine) {
        wrapped.push('');
      } else {
        let rem = cleanLine;
        while (rem.length > 0) {
          let cut = rem.length;
          while (cut > 1 && mono.widthOfTextAtSize(rem.slice(0, cut), fontSize) > contentW - 20) {
            cut -= 1;
          }
          wrapped.push(rem.slice(0, cut));
          rem = rem.slice(cut);
        }
      }
    }
    const blockH = wrapped.length * lineH + 14;
    ensureSpace(Math.min(blockH, 160));

    // Draw line by line so very tall code blocks paginate cleanly
    for (let i = 0; i < wrapped.length; i += 1) {
      ensureSpace(lineH + 6);
      page.drawRectangle({
        x: marginX,
        y: cursorY - lineH + 2,
        width: contentW,
        height: lineH + 2,
        color: palette.codeBg,
      });
      if (wrapped[i]) {
        page.drawText(wrapped[i], {
          x: marginX + 10,
          y: cursorY - lineH + 5,
          size: fontSize,
          font: mono,
          color: palette.heading,
        });
      }
      cursorY -= lineH;
    }
    cursorY -= 8;
    codeLines = [];
  };

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();

    if (trimmed.startsWith('```')) {
      if (inCodeBlock) {
        flushCodeBlock();
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(rawLine);
      continue;
    }

    if (!trimmed) {
      cursorY -= 8;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      ensureSpace(16);
      page.drawRectangle({
        x: marginX,
        y: cursorY - 6,
        width: contentW,
        height: 0.8,
        color: palette.rule,
      });
      cursorY -= 16;
      continue;
    }

    // Headings (#, ##, ###)
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2].replace(/\*\*(.*?)\*\*/g, '$1').trim();
      const size = level === 1 ? 20 : level === 2 ? 15 : 12.5;
      const lineH = size * 1.38;
      const wrapped = wrapTextLines(text, contentW, (s) => bold.widthOfTextAtSize(s, size));
      ensureSpace(wrapped.length * lineH + 14);
      if (level <= 2) {
        headings.push({ title: sanitizeWinAnsi(text), pageNumber: pageNum });
      }
      cursorY -= level === 1 ? 4 : 8;
      for (const wl of wrapped) {
        page.drawText(wl, {
          x: marginX,
          y: cursorY - size,
          size,
          font: bold,
          color: level === 1 ? palette.heading : palette.accent,
        });
        cursorY -= lineH;
      }
      if (level === 1) {
        page.drawRectangle({
          x: marginX,
          y: cursorY + 2,
          width: Math.min(contentW, 96),
          height: 1.5,
          color: palette.accent,
        });
        cursorY -= 8;
      } else {
        cursorY -= 3;
      }
      continue;
    }

    // Blockquote (> ...)
    if (trimmed.startsWith('>')) {
      const quoteText = trimmed.replace(/^>\s*/, '').replace(/\*\*(.*?)\*\*/g, '$1');
      const size = 10.5;
      const lineH = 15;
      const wrapped = wrapTextLines(quoteText, contentW - 22, (s) =>
        italic.widthOfTextAtSize(s, size)
      );
      const boxH = wrapped.length * lineH + 10;
      ensureSpace(boxH + 4);
      page.drawRectangle({
        x: marginX,
        y: cursorY - boxH + 4,
        width: contentW,
        height: boxH,
        color: palette.quoteBg,
      });
      page.drawRectangle({
        x: marginX,
        y: cursorY - boxH + 4,
        width: 3,
        height: boxH,
        color: palette.accent,
      });
      cursorY -= 6;
      for (const wl of wrapped) {
        page.drawText(wl, {
          x: marginX + 12,
          y: cursorY - size,
          size,
          font: italic,
          color: palette.body,
        });
        cursorY -= lineH;
      }
      cursorY -= 8;
      continue;
    }

    // Bullet or Numbered list item
    const listMatch = trimmed.match(/^([-*]|\d+\.)\s+(.+)$/);
    if (listMatch) {
      const marker = listMatch[1] === '-' || listMatch[1] === '*' ? '-' : listMatch[1];
      const bodyText = listMatch[2].replace(/\*\*(.*?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1');
      const size = 10.5;
      const lineH = 15.5;
      const indent = 18;
      const wrapped = wrapTextLines(bodyText, contentW - indent, (s) =>
        regular.widthOfTextAtSize(s, size)
      );
      ensureSpace(wrapped.length * lineH + 4);
      page.drawText(marker, {
        x: marginX + 4,
        y: cursorY - size,
        size,
        font: bold,
        color: palette.accent,
      });
      for (const wl of wrapped) {
        ensureSpace(lineH);
        page.drawText(wl, {
          x: marginX + indent,
          y: cursorY - size,
          size,
          font: regular,
          color: palette.body,
        });
        cursorY -= lineH;
      }
      cursorY -= 2;
      continue;
    }

    // Standard Paragraph
    const plain = trimmed.replace(/\*\*(.*?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1');
    const size = 10.8;
    const lineH = 16;
    const wrapped = wrapTextLines(plain, contentW, (s) => regular.widthOfTextAtSize(s, size));
    for (const wl of wrapped) {
      ensureSpace(lineH + 2);
      page.drawText(wl, {
        x: marginX,
        y: cursorY - size,
        size,
        font: regular,
        color: palette.body,
      });
      cursorY -= lineH;
    }
    cursorY -= 4;
  }

  if (inCodeBlock) flushCodeBlock();

  // Optional Page Numbers
  if (options.includePageNumbers !== false) {
    const allPages = doc.getPages();
    const total = allPages.length;
    allPages.forEach((p, idx) => {
      const label = `Page ${idx + 1} / ${total}`;
      const w = regular.widthOfTextAtSize(label, 9);
      p.drawText(label, {
        x: pageW - marginX - w,
        y: 24,
        size: 9,
        font: regular,
        color: palette.muted,
      });
      if (options.title?.trim()) {
        p.drawText(sanitizeWinAnsi(options.title.trim()).slice(0, 64), {
          x: marginX,
          y: 24,
          size: 9,
          font: regular,
          color: palette.muted,
        });
      }
    });
  }

  let bytes = await doc.save({ useObjectStreams: true });
  if (options.includeBookmarks !== false && headings.length > 0) {
    const withBookmarks = await setPdfBookmarks(bytes, headings);
    bytes = withBookmarks.bytes;
  }

  return {
    bytes,
    pageCount: doc.getPageCount(),
    headingsIndexed: headings.length,
  };
}

// ============================================================================
// 5. Pure-TS Pixel Diff Engine (Shared by Visual Diff Studio & Unit Tests)
// ============================================================================

export interface PixelDiffMetrics {
  width: number;
  height: number;
  totalPixels: number;
  changedPixels: number;
  diffPercent: number;
  diffRgba: Uint8ClampedArray;
}

/**
 * Compares two RGBA buffers pixel-by-pixel and builds a high-contrast heatmap highlighting
 * changed pixels in crimson (#F43F5E) over a dimmed grayscale baseline.
 */
export function computeRgbaPixelDiff(
  rgbaA: Uint8ClampedArray,
  rgbaB: Uint8ClampedArray,
  width: number,
  height: number,
  threshold = 24
): PixelDiffMetrics {
  const totalPixels = width * height;
  const diffRgba = new Uint8ClampedArray(totalPixels * 4);
  let changedPixels = 0;

  for (let i = 0; i < totalPixels; i += 1) {
    const idx = i * 4;
    const rA = rgbaA[idx] ?? 255;
    const gA = rgbaA[idx + 1] ?? 255;
    const bA = rgbaA[idx + 2] ?? 255;

    const rB = rgbaB[idx] ?? 255;
    const gB = rgbaB[idx + 1] ?? 255;
    const bB = rgbaB[idx + 2] ?? 255;

    const delta = Math.abs(rA - rB) + Math.abs(gA - gB) + Math.abs(bA - bB);
    if (delta > threshold) {
      changedPixels += 1;
      // Vivid crimson highlight for visual changes
      diffRgba[idx] = 244;
      diffRgba[idx + 1] = 63;
      diffRgba[idx + 2] = 94;
      diffRgba[idx + 3] = 255;
    } else {
      // Softened grayscale baseline so changes jump out immediately
      const luma = Math.round(rA * 0.299 + gA * 0.587 + bA * 0.114);
      const faded = Math.round(255 - (255 - luma) * 0.25);
      diffRgba[idx] = faded;
      diffRgba[idx + 1] = faded;
      diffRgba[idx + 2] = faded;
      diffRgba[idx + 3] = 255;
    }
  }

  const diffPercent =
    totalPixels > 0 ? Number(((changedPixels / totalPixels) * 100).toFixed(3)) : 0;

  return {
    width,
    height,
    totalPixels,
    changedPixels,
    diffPercent,
    diffRgba,
  };
}
