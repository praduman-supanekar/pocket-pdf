import {
  FEATURE_CATEGORY_MAP,
  type FeatureCategoryId,
  type FeatureRegistryItem,
} from './featureRegistry';

export type DiscoveryFilterStatus =
  | 'all'
  | 'available'
  | 'beta'
  | 'experimental'
  | 'coming_soon'
  | 'favorites'
  | 'recent'
  | 'local';

export type DiscoverySortBy =
  | 'relevance'
  | 'alphabetical'
  | 'most-used'
  | 'recently-used'
  | 'popular'
  | 'newest'
  | 'category';

export interface DiscoveryQueryOptions {
  query?: string;
  statusFilter?: DiscoveryFilterStatus;
  categoryId?: FeatureCategoryId | 'all';
  inputFormat?: string;
  outputFormat?: string;
  sortBy?: DiscoverySortBy;
  favoriteIds?: Set<string>;
  recentIds?: string[];
  usageCounts?: Record<string, number>;
  collectionFeatureIds?: Set<string> | null;
}

export interface ScoredFeatureResult {
  item: FeatureRegistryItem;
  score: number;
  matchedReasons: string[];
}

interface IntentRule {
  triggers: string[];
  boostTags: string[];
  boostIds: string[];
  label: string;
}

const INTENT_RULES: IntentRule[] = [
  {
    triggers: ['smaller', 'reduce size', 'shrink', 'too big', 'portal limit', 'compress', 'mb', 'kb', 'lightweight'],
    boostTags: ['compress', 'compression', 'size', 'portal'],
    boostIds: ['targetCompress', 'smartOptimizer', 'optimize', 'splitBySize', 'grayscalePrint'],
    label: 'Reduce PDF file size',
  },
  {
    triggers: ['personal information', 'confidential', 'private', 'sensitive', 'hide', 'aadhaar', 'pan', 'redact', 'strip author'],
    boostTags: ['privacy', 'zero-leak', 'metadata', 'deep-scrub'],
    boostIds: ['piiRedactor', 'scrubMetadata', 'threatSanitizer', 'regexStudio'],
    label: 'Remove personal or confidential info',
  },
  {
    triggers: ['combine', 'join', 'merge', 'together', 'packet', 'append'],
    boostTags: ['multi-file'],
    boostIds: ['merge', 'autoTocMerge', 'interleave', 'batchZipProcessor'],
    label: 'Combine multiple PDFs',
  },
  {
    triggers: ['photo to document', 'picture', 'camera', 'receipt', 'scan paper', 'jpg to pdf', 'png to pdf'],
    boostTags: ['camera', 'scanner', 'conversion'],
    boostIds: ['imagesToPdf', 'cameraDocScanner', 'blankDupCleaner'],
    label: 'Turn photos or scans into PDF',
  },
  {
    triggers: ['extract table', 'tables', 'excel', 'csv', 'spreadsheet', 'bank statement', 'invoice data'],
    boostTags: ['csv', 'data', 'spatial'],
    boostIds: ['tableExtractor', 'regexStudio'],
    label: 'Extract structured table data',
  },
  {
    triggers: ['pdf into images', 'save as png', 'jpg', 'webp', 'extract images', 'photos out'],
    boostTags: ['raster', 'exif', 'zip'],
    boostIds: ['pdfToImages', 'imageExtractor'],
    label: 'Convert PDF pages or extract images',
  },
  {
    triggers: ['compare', 'difference', 'diff', 'changes', 'forged', 'altered', 'contract check'],
    boostTags: ['diff', 'forensics'],
    boostIds: ['pdfTextDiff', 'visualDiff'],
    label: 'Compare two PDF documents',
  },
  {
    triggers: ['sign', 'signature', 'autograph', 'initial', 'pades', 'ecdsa', 'verify signature', 'digital certificate'],
    boostTags: ['signature', 'crypto', 'pades'],
    boostIds: ['padesCryptoSigner', 'visualSign'],
    label: 'Sign or cryptographically verify a PDF document',
  },
  {
    triggers: ['searchable', 'ocr', 'scanned pdf', 'recognize text', 'cannot select text'],
    boostTags: ['ocr', 'ats', 'text-ratio'],
    boostIds: ['roadmap-tesseract-ocr', 'resumeAts', 'pdfToMarkdown', 'cameraDocScanner'],
    label: 'Recognize or inspect scanned text',
  },
  {
    triggers: ['password', 'encrypt', 'unlock', 'protect', 'lock'],
    boostTags: ['crypto', 'qpdf-wasm'],
    boostIds: ['pdfSecurity', 'recipeVault'],
    label: 'Encrypt or unlock PDFs',
  },
  {
    triggers: ['study', 'notes', 'notebook', 'cornell', 'lined', 'grid', 'poster', 'print', 'business card', 'bleed', 'trim marks', 'gutter'],
    boostTags: ['stationery', 'print', 'study', 'prepress'],
    boostIds: ['pageCanvasTemplates', 'posterTiler', 'stepAndRepeat', 'prepressMarksGutter', 'nUpLayout', 'booklet', 'grayscalePrint'],
    label: 'Print layouts, cards & study stationery',
  },
  {
    triggers: ['word', 'docx', 'editable document', 'convert to word'],
    boostTags: ['conversion', 'office'],
    boostIds: ['pdfToDocx', 'pdfToMarkdown'],
    label: 'Convert PDF to Word (.docx)',
  },
  {
    triggers: ['csv to pdf', 'json to pdf', 'table pdf', 'generate table', 'mail merge', 'bulk fill'],
    boostTags: ['csv', 'forms', 'batch'],
    boostIds: ['csvJsonToPdf', 'acroFormMailMerge', 'acroFormSchemaCloner'],
    label: 'CSV/JSON table PDFs & batch form mail-merge',
  },
  {
    triggers: ['highlight', 'sticky note', 'annotate', 'whiteout', 'eraser', 'rubber stamp', 'approved', 'paid'],
    boostTags: ['review', 'edit', 'office'],
    boostIds: ['realAnnotator', 'whiteoutTextBox', 'vectorStampStudio'],
    label: 'Annotate, whiteout, or stamp a PDF',
  },
  {
    triggers: ['accessibility', 'pdf-ua', 'wcag', 'screen reader', 'dyslexia', 'e-ink', 'kindle', 'glare'],
    boostTags: ['accessibility'],
    boostIds: ['accessibilityFixer', 'einkDyslexiaOptimizer', 'resumeAts'],
    label: 'Accessibility & reading optimization',
  },
  {
    triggers: ['barcode', 'code128', 'ean13', 'upi qr', 'upi', 'wifi qr', 'vcard', 'qr standee', 'shipping label'],
    boostTags: ['barcode', 'qr'],
    boostIds: ['qrBadgeMaker', 'barcodeStamper', 'qrVerifyStamp'],
    label: 'Create printable barcodes & UPI / Wi-Fi / vCard QR badges',
  },
  {
    triggers: ['gst invoice', 'gst', 'tax invoice', 'rent receipt', 'hra', 'certificate', 'academic', 'bibliography', 'apa', 'ieee', 'mla'],
    boostTags: ['business', 'office', 'academic'],
    boostIds: ['officeDocBuilder', 'academicBuilder', 'csvJsonToPdf'],
    label: 'Build GST invoices, rent receipts, certificates & academic papers',
  },
  {
    triggers: ['pdf/a', 'pdfa', 'archival', 'archive', 'iso 19005', 'long term'],
    boostTags: ['archival', 'iso-19005'],
    boostIds: ['pdfaArchivalConverter', 'preflightAuditor'],
    label: 'Convert PDF to ISO PDF/A-2b archival format',
  },
  {
    triggers: ['layers', 'ocg', 'cad', 'blueprint', 'dewarp', 'perspective', 'skewed', 'dpi', 'downsample', 'webp', 'svg'],
    boostTags: ['scanner', 'compression', 'conversion'],
    boostIds: ['pdfLayersLab', 'perspectiveDewarp', 'selectiveDpiDownsampler', 'modernImageToPdf'],
    label: 'Layers, perspective dewarp, DPI downsampling & WebP/SVG conversion',
  },
  {
    triggers: ['rename', 'batch rename', 'csv index', 'remove watermark', 'watermark scrub', 'clickable link', 'hyperlink', 'mailto'],
    boostTags: ['organization', 'cleanup', 'productivity'],
    boostIds: ['smartBatchRenamer', 'watermarkScrubber', 'autoHyperlinkDetector'],
    label: 'Batch rename, scrub watermarks & embed clickable hyperlinks',
  },
  {
    triggers: ['exhibit', 'court binder', 'legal', 'indemnity', 'contract risk', 'clause', 'auto-renewal', 'non-compete'],
    boostTags: ['legal', 'bates'],
    boostIds: ['legalExhibitBinder', 'contractRiskHighlighter', 'batesNumbering'],
    label: 'Legal exhibit binders & contract risk clause highlighting',
  },
  {
    triggers: ['forensics', 'tamper', 'eof', 'shadow revisions', 'clean rebuild', 'incremental save', 'anti-leak', 'tiled watermark'],
    boostTags: ['forensics', 'security', 'repair'],
    boostIds: ['forensicsTimelineLab', 'linearizeCleanRebuild', 'antiLeakTiledWatermark', 'threatSanitizer'],
    label: 'PDF forensics timeline audit, clean rebuild & anti-leak deterrence',
  },
  {
    triggers: ['auto calc', 'form math', 'sum form', 'cad ruler', 'scale grid', 'readability', 'reading time', 'word count', 'toc extract', 'bilingual', 'side by side', 'split by bookmarks', 'every n pages'],
    boostTags: ['forms', 'intelligence', 'batch', 'translation'],
    boostIds: ['formCalcEngine', 'cadScaleGridOverlay', 'readabilityStatsLab', 'tocOutlineExtractor', 'bilingualParallelBuilder', 'smartChunkSplitterZip'],
    label: 'Form auto-calc, CAD grid, TOC/readability analytics & smart chunk splitting',
  },
  {
    triggers: ['summarize', 'summary', 'executive brief', 'tldr', 'glossary', 'marathi', 'hindi', 'otsu', 'binarize', 'ocr prep', 'clean scan'],
    boostTags: ['intelligence', 'translation', 'ocr'],
    boostIds: ['extractiveSummarizer', 'bilingualGlossaryTool', 'ocrPrepEnhancer'],
    label: 'Offline extractive summary, bilingual glossary & OCR-prep binarization',
  },
  {
    triggers: ['font audit', 'embedded fonts', 'cmyk', 'ink coverage', 'tac', 'toner', 'presentation', 'slide transitions', 'kiosk', 'fullscreen'],
    boostTags: ['validation', 'print', 'viewer'],
    boostIds: ['fontCompatibilityAuditor', 'inkCoverageEstimator', 'presentationDeckBuilder'],
    label: 'Font audit, CMYK ink coverage & presentation slide transitions',
  },
  {
    triggers: ['internal link', 'goto', 'nav bar', 'orientation', 'portrait', 'landscape', 'notes margin', 'review gutter', 'stylus margin'],
    boostTags: ['editing', 'pages', 'review'],
    boostIds: ['internalLinkBuilder', 'orientationNormalizer', 'reviewNotesMarginAdder'],
    label: 'Internal /GoTo nav bar, orientation normalizer & review notes margin',
  },
  {
    triggers: ['multi pdf search', 'search across pdfs', 'concordance', 'merkle', 'chain of custody', 'batch hash', 'classify', 'auto tag', 'categorize'],
    boostTags: ['search', 'security', 'automation'],
    boostIds: ['multiPdfSearchIndexer', 'merkleAuditPackager', 'docRulesTaggerEngine'],
    label: 'Multi-PDF concordance search, SHA-256 Merkle proof & auto-classifier',
  },
  {
    triggers: ['shape', 'arrow', 'callout', 'draw box', 'logo', 'stamp logo', 'image overlay', 'border', 'frame', 'dark mode', 'night mode', 'oled', 'invert'],
    boostTags: ['edit', 'branding', 'viewer'],
    boostIds: ['vectorShapeCallout', 'imageOverlayStamper', 'pageBorderFrame', 'darkModeInverter'],
    label: 'Shapes/callouts, logo overlay, decorative frames & OLED dark mode',
  },
  {
    triggers: ['duplicate page', 'section divider', 'safe margin', 'shrink to fit', '6-up', '9-up', 'handout', 'facing spread', 'two page spread'],
    boostTags: ['pages', 'print', 'layout'],
    boostIds: ['pageDuplicatorDivider', 'safePrintMarginShrinker', 'compactHandoutGrid', 'facingSpreadStitcher'],
    label: 'Page duplication/dividers, safe print margins, 6/9-up grids & facing spreads',
  },
  {
    triggers: ['html to pdf', 'pdf to html', 'webpage', 'rich text', 'contact sheet', 'photo album', 'photo grid', 'collage'],
    boostTags: ['conversion', 'html', 'gallery'],
    boostIds: ['htmlSnippetToPdf', 'pdfToStandaloneHtml', 'photoContactSheetPdf'],
    label: 'HTML ↔ PDF conversion & multi-photo contact sheet albums',
  },
  {
    triggers: ['page bloat', 'heaviest page', 'why pdf big', 'dither', 'bayer', 'halftone', '1-bit', 'deskew', 'crooked scan', 'straighten scan'],
    boostTags: ['compression', 'scanner', 'monochrome'],
    boostIds: ['pageSizeBloatAnalyzer', 'monochromeDitherArchiver', 'autoDeskewStraightener'],
    label: 'Page bloat profiling, Bayer 1-bit archival dithering & scan auto-deskew',
  },
  {
    triggers: ['permissions', 'print lock', 'copy lock', 'encryption audit', 'steganography', 'invisible watermark', 'forensic fingerprint', 'signature field', 'sign here', 'rename form fields', 'bulk prefix', 'tooltip'],
    boostTags: ['security', 'forensics', 'forms', 'signatures'],
    boostIds: ['permissionLockInspector', 'steganographyTextWatermark', 'signatureFieldPlacer', 'formFieldRenamerBulk'],
    label: 'Permissions audit, invisible stego ID, /Sig placeholder & bulk form renamer',
  },
  {
    triggers: ['export comments', 'review notes', 'annotation report', 'flatten annotations', 'bake comments', 'structural diff', 'metadata diff', 'custom metadata', 'xmp'],
    boostTags: ['review', 'annotations', 'diff', 'metadata'],
    boostIds: ['annotationSummaryExporter', 'annotationFlattenerBaker', 'structuralSchemaDiff', 'deepXmpCustomMetaEditor'],
    label: 'Annotation report export/flattening, structural PDF diff & custom metadata studio',
  },
  {
    triggers: ['hex viewer', 'raw pdf', 'xref', 'trailer', 'pdf/a', 'pdf/x', 'pdf/ua', 'compliance', 'corrupt pdf', 'damaged pdf', 'salvage', 'repair broken'],
    boostTags: ['developer', 'validation', 'repair', 'salvage'],
    boostIds: ['pdfSyntaxHexInspector', 'pdfStandardsComplianceChecker', 'corruptPdfSalvageRebuilder'],
    label: 'Raw PDF syntax/hex lab, PDF/A·X·UA compliance validator & corrupt PDF salvage',
  },
  {
    triggers: ['reading order', 'screen reader', 'alt text', 'doi', 'arxiv', 'isbn', 'bibtex', 'citations', 'invoice extractor', 'gstin', 'receipt parser', 'grand total'],
    boostTags: ['accessibility', 'academic', 'business', 'finance'],
    boostIds: ['readingOrderTextAuditor', 'citationFootnoteExtractor', 'invoiceReceiptFieldExtractor'],
    label: 'Reading-order audit, DOI/BibTeX citation harvester & offline GST invoice extractor',
  },
  {
    triggers: ['pagelabels', 'roman numerals', 'front matter', 'viewer preferences', 'two page spread', 'duplex print', 'batch watermark', 'batch bates', 'strip header', 'remove footer'],
    boostTags: ['pages', 'viewer', 'batch', 'margins'],
    boostIds: ['pageLabelNumberingStudio', 'viewerPreferencesStudio', 'batchWatermarkStamperZip', 'headerFooterCropStripper'],
    label: 'Logical /PageLabels, viewer preferences, batch watermark ZIP & header/footer stripper',
  },
  {
    triggers: ['dot grid', 'graph paper', 'isometric', 'music staff', 'stationery', 'plain text', 'dehyphenate', 'reflow', 'keyword highlight', 'regex audit'],
    boostTags: ['stationery', 'text', 'review'],
    boostIds: ['vectorLineGridNotebook', 'pdfToPlainTextCleaner', 'keywordRegexRedactionAudit'],
    label: 'Vector stationery paper, smart plain-text reflow & keyword highlight audit',
  },
  {
    triggers: ['color space', 'spot color', 'transparency', 'smask', 'image dpi', 'low res', 'object graph', 'treemap', 'stream size'],
    boostTags: ['preflight', 'images', 'developer'],
    boostIds: ['colorSpaceChannelInspector', 'imageResolutionAuditLab', 'pdfObjectSizeTreeMap'],
    label: 'Color space/transparency audit, image DPI preflight & object stream treemap',
  },
  {
    triggers: ['checklist pdf', 'fillable checklist', 'survey form', 'auto bookmarks', 'heading detector', 'ical qr', 'event qr', 'asset tag', 'flashcards', 'study cards'],
    boostTags: ['forms', 'bookmarks', 'qr', 'study'],
    boostIds: ['formCheckboxRadioMatrix', 'bookmarkOutlineAutoBuilder', 'qrContactEventPdfCard', 'studyFlashcardsPdfBuilder'],
    label: 'Checklist AcroForms, auto-heading bookmarks, event/asset QR sheets & study flashcards',
  },
  {
    triggers: ['macro workflow', 'workflow chain', 'divider merge', 'binder merge', 'thumbnail sheet', 'contact sheet', 'wall poster', 'blueprint tile'],
    boostTags: ['automation', 'workflow', 'batch', 'print'],
    boostIds: ['pdfMacroWorkflowRunner', 'batchPdfMergerCoverDivider', 'pdfPageGridThumbnailSheet', 'pdfPosterBannerBlueprint'],
    label: 'Offline macro chains, divider binder merge, thumbnail contact sheets & wall poster tiler',
  },
  {
    triggers: ['redline', 'contract diff', 'amendment report', 'forensic evidence', 'chain of custody', 'evidence zip', 'affidavit'],
    boostTags: ['legal', 'forensics', 'diff', 'security'],
    boostIds: ['legalRedlineClauseComparer', 'pdfDigitalEvidencePackager', 'pdfMetadataBatchScrubberZip'],
    label: 'Contract redline amendment PDFs, forensic evidence custody bundles & batch metadata scrub',
  },
  {
    triggers: ['ats resume', 'cv builder', 'business proposal', 'sow', 'statement of work', 'meeting minutes', 'mom', 'action items'],
    boostTags: ['business', 'resume', 'productivity', 'generator'],
    boostIds: ['resumeStructuredPdfBuilder', 'businessProposalBriefBuilder', 'meetingMinutesActionPdf'],
    label: 'ATS vector resumes, business proposals / SOW & interactive meeting minutes (MoM)',
  },
  {
    triggers: ['classification ribbon', 'confidential banner', 'font subset', 'tounicode', 'cmap', 'pdf/ua', 'accessibility fix', 'bulk qr', 'csv qr'],
    boostTags: ['accessibility', 'fonts', 'qr', 'security'],
    boostIds: ['pdfTextWatermarkPatternLab', 'pdfFontSubsetTextExtractor', 'pdfAccessibilityTagAuditFix', 'offlineQrBatchCsvSheet'],
    label: 'Classification banners, font/CMap inspection, PDF/UA quick-fixer & bulk CSV QR sheets',
  },
];

export const SUGGESTED_INTENT_PROMPTS: Array<{ label: string; query: string }> = [
  { label: 'Reduce PDF size', query: 'make PDF smaller' },
  { label: 'Remove confidential info', query: 'remove personal information' },
  { label: 'Extract tables to CSV', query: 'extract tables' },
  { label: 'Convert PDF to images', query: 'convert pdf into images' },
  { label: 'Compare two documents', query: 'compare two documents' },
  { label: 'Sign a document', query: 'sign document' },
  { label: 'Scanned PDF search (OCR)', query: 'make scanned PDFs searchable' },
  { label: 'Photo to document', query: 'photo to document' },
];

/**
 * Computes bounded Damerau-Levenshtein edit distance for responsive typo-tolerant search.
 */
export function damerauLevenshtein(a: string, b: string): number {
  const al = a.length;
  const bl = b.length;
  if (al === 0) return bl;
  if (bl === 0) return al;
  if (Math.abs(al - bl) > 3) return 4;

  const dp: number[][] = Array.from({ length: al + 1 }, () => new Array<number>(bl + 1).fill(0));
  for (let i = 0; i <= al; i += 1) dp[i][0] = i;
  for (let j = 0; j <= bl; j += 1) dp[0][j] = j;

  for (let i = 1; i <= al; i += 1) {
    for (let j = 1; j <= bl; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }
  return dp[al][bl];
}

function normalize(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9/\s.-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function scoreFeatureAgainstQuery(
  item: FeatureRegistryItem,
  rawQuery: string
): ScoredFeatureResult {
  const q = normalize(rawQuery);
  if (!q) {
    return { item, score: item.popularRank, matchedReasons: [] };
  }

  const nameLower = normalize(item.name);
  const shortLower = normalize(item.shortTitle);
  const descLower = normalize(item.description);
  const catName = normalize(FEATURE_CATEGORY_MAP.get(item.categoryId)?.name ?? '');
  const formatsText = normalize([...item.inputFormats, ...item.outputFormats].join(' '));
  const keywordsText = normalize(item.keywords.join(' '));
  const synonymsText = normalize(item.synonyms.join(' '));
  const intentsText = normalize(item.intents.join(' '));
  const fullBlob = `${nameLower} ${shortLower} ${catName} ${keywordsText} ${synonymsText} ${intentsText} ${formatsText} ${descLower}`;
  const blobWords = Array.from(new Set(fullBlob.split(/\s+/).filter((w) => w.length >= 2)));

  let score = 0;
  const reasons = new Set<string>();

  // Exact full phrase bonuses
  if (nameLower === q || shortLower === q) {
    score += 300;
    reasons.add('Exact match');
  } else if (nameLower.includes(q)) {
    score += 170;
    reasons.add('Feature name');
  }
  if (synonymsText.includes(q)) {
    score += 150;
    reasons.add('Synonym match');
  }
  if (intentsText.includes(q)) {
    score += 140;
    reasons.add('Intent match');
  }
  if (catName.includes(q)) {
    score += 90;
    reasons.add(`Category: ${FEATURE_CATEGORY_MAP.get(item.categoryId)?.name}`);
  }

  // Deterministic intent rule matching
  for (const rule of INTENT_RULES) {
    const matchedTrigger = rule.triggers.some((t) => q.includes(t) || t.includes(q));
    if (!matchedTrigger) continue;
    if (rule.boostIds.includes(item.id)) {
      score += 165 - rule.boostIds.indexOf(item.id) * 18;
      reasons.add(`Intent: ${rule.label}`);
    } else if (rule.boostTags.some((tg) => item.tags.includes(tg))) {
      score += 75;
      reasons.add(`Intent: ${rule.label}`);
    }
  }

  // Per-token & typo-tolerant scoring
  const terms = q.split(/\s+/).filter((t) => t.length >= 2);
  let matchedTerms = 0;
  for (const term of terms) {
    let termHit = false;

    if (nameLower.includes(term) || shortLower.includes(term)) {
      score += 55;
      termHit = true;
    } else if (keywordsText.includes(term) || synonymsText.includes(term)) {
      score += 42;
      reasons.add(`Keyword: ${term}`);
      termHit = true;
    } else if (catName.includes(term) || formatsText.includes(term)) {
      score += 34;
      reasons.add(formatsText.includes(term) ? `Format: ${term.toUpperCase()}` : `Category`);
      termHit = true;
    } else if (intentsText.includes(term) || descLower.includes(term)) {
      score += 24;
      termHit = true;
    } else if (term.length >= 4) {
      // Fuzzy / typo tolerance check
      const maxDist = term.length >= 6 ? 2 : 1;
      let bestFuzzyWord: string | null = null;
      let bestDist = 99;
      for (const word of blobWords) {
        if (Math.abs(word.length - term.length) > maxDist) continue;
        const dist = damerauLevenshtein(term, word);
        if (dist <= maxDist && dist < bestDist) {
          bestDist = dist;
          bestFuzzyWord = word;
          if (dist === 1) break;
        }
      }
      if (bestFuzzyWord !== null) {
        score += bestDist === 1 ? 30 : 20;
        reasons.add(`Fuzzy: "${bestFuzzyWord}"`);
        termHit = true;
      }
    }

    if (termHit) matchedTerms += 1;
  }

  // Multi-word coverage bonus so multi-term intent queries prioritize full matches
  if (terms.length > 1 && matchedTerms === terms.length) {
    score += 50;
  }

  // Slight availability preference when scores tie
  if (score > 0 && item.status === 'AVAILABLE') {
    score += 6;
  }

  return {
    item,
    score,
    matchedReasons: Array.from(reasons).slice(0, 3),
  };
}

export function queryFeatures(
  features: FeatureRegistryItem[],
  options: DiscoveryQueryOptions = {}
): ScoredFeatureResult[] {
  const {
    query = '',
    statusFilter = 'all',
    categoryId = 'all',
    inputFormat = 'all',
    outputFormat = 'all',
    sortBy = query.trim() ? 'relevance' : 'popular',
    favoriteIds = new Set<string>(),
    recentIds = [],
    usageCounts = {},
    collectionFeatureIds = null,
  } = options;

  const recentSet = new Set(recentIds);

  const filtered = features.filter((item) => {
    if (categoryId !== 'all' && item.categoryId !== categoryId) return false;
    if (collectionFeatureIds && !collectionFeatureIds.has(item.id)) return false;

    if (statusFilter === 'available' && item.status !== 'AVAILABLE' && item.status !== 'BETA') {
      return false;
    }
    if (statusFilter === 'beta' && item.status !== 'BETA') return false;
    if (statusFilter === 'experimental' && item.status !== 'EXPERIMENTAL') return false;
    if (statusFilter === 'coming_soon' && item.status !== 'COMING_SOON') return false;
    if (statusFilter === 'favorites' && !favoriteIds.has(item.id)) return false;
    if (statusFilter === 'recent' && !recentSet.has(item.id)) return false;
    if (statusFilter === 'local' && item.processingMode === 'planned') return false;

    if (
      inputFormat !== 'all' &&
      !item.inputFormats.some((fmt) => fmt.toUpperCase() === inputFormat.toUpperCase())
    ) {
      return false;
    }
    if (
      outputFormat !== 'all' &&
      !item.outputFormats.some((fmt) => fmt.toUpperCase() === outputFormat.toUpperCase())
    ) {
      return false;
    }

    return true;
  });

  const q = query.trim();
  const scored: ScoredFeatureResult[] = q
    ? filtered
        .map((item) => scoreFeatureAgainstQuery(item, q))
        .filter((res) => res.score > 0)
    : filtered.map((item) => ({ item, score: item.popularRank, matchedReasons: [] }));

  const recentIndexMap = new Map(recentIds.map((id, idx) => [id, idx]));

  scored.sort((a, b) => {
    if (sortBy === 'alphabetical') {
      return a.item.name.localeCompare(b.item.name);
    }
    if (sortBy === 'most-used') {
      const diff = (usageCounts[b.item.id] ?? 0) - (usageCounts[a.item.id] ?? 0);
      if (diff !== 0) return diff;
      return b.item.popularRank - a.item.popularRank;
    }
    if (sortBy === 'recently-used') {
      const idxA = recentIndexMap.get(a.item.id) ?? 99999;
      const idxB = recentIndexMap.get(b.item.id) ?? 99999;
      if (idxA !== idxB) return idxA - idxB;
      return b.item.popularRank - a.item.popularRank;
    }
    if (sortBy === 'newest') {
      const cmp = b.item.addedVersion.localeCompare(a.item.addedVersion);
      if (cmp !== 0) return cmp;
      return a.item.name.localeCompare(b.item.name);
    }
    if (sortBy === 'category') {
      const ordA = FEATURE_CATEGORY_MAP.get(a.item.categoryId)?.order ?? 999;
      const ordB = FEATURE_CATEGORY_MAP.get(b.item.categoryId)?.order ?? 999;
      if (ordA !== ordB) return ordA - ordB;
      return a.item.name.localeCompare(b.item.name);
    }
    if (sortBy === 'popular') {
      const scoreA = a.item.popularRank + (usageCounts[a.item.id] ?? 0) * 5;
      const scoreB = b.item.popularRank + (usageCounts[b.item.id] ?? 0) * 5;
      return scoreB - scoreA;
    }
    // Relevance default (when searching, score desc; tiebreak by popularRank)
    if (b.score !== a.score) return b.score - a.score;
    return b.item.popularRank - a.item.popularRank;
  });

  return scored;
}

export function getDistinctFormats(
  features: FeatureRegistryItem[]
): { inputs: string[]; outputs: string[] } {
  const inputs = new Set<string>();
  const outputs = new Set<string>();
  for (const item of features) {
    for (const i of item.inputFormats) inputs.add(i.toUpperCase());
    for (const o of item.outputFormats) outputs.add(o.toUpperCase());
  }
  return {
    inputs: Array.from(inputs).sort(),
    outputs: Array.from(outputs).sort(),
  };
}
