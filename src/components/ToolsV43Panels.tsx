import React from 'react';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import type { ToolId } from './toolRegistry';
import { ToolsV43IntelPrepPanels } from './ToolsV43IntelPrepPanels';
import { ToolsV43LayoutAuditPanels } from './ToolsV43LayoutAuditPanels';

export const V43_INTEL_PREP_IDS: ToolId[] = [
  'extractiveSummarizer',
  'bilingualGlossaryTool',
  'ocrPrepEnhancer',
  'fontCompatibilityAuditor',
  'inkCoverageEstimator',
  'presentationDeckBuilder',
];

export const V43_LAYOUT_AUDIT_IDS: ToolId[] = [
  'internalLinkBuilder',
  'orientationNormalizer',
  'reviewNotesMarginAdder',
  'multiPdfSearchIndexer',
  'merkleAuditPackager',
  'docRulesTaggerEngine',
];

export const V43_TOOL_IDS: ToolId[] = [
  ...V43_INTEL_PREP_IDS,
  ...V43_LAYOUT_AUDIT_IDS,
];

interface ToolsV43PanelsProps {
  activeToolId: ToolId;
  files: LoadedPdfFile[];
  primaryFile: LoadedPdfFile | null;
  onLoadCustomDemoPdfs: (
    items: Array<{ name: string; bytes: Uint8Array; isDemo: boolean }>
  ) => Promise<void>;
  onChainOutput: (bytes: Uint8Array, name: string) => Promise<void>;
  onRecordReceipt: (entry: SessionReceiptEntry) => void;
  onNotify: (tone: ToastTone, title: string, detail?: string) => void;
}

export const ToolsV43Panels: React.FC<ToolsV43PanelsProps> = (props) => {
  if (V43_INTEL_PREP_IDS.includes(props.activeToolId)) {
    return <ToolsV43IntelPrepPanels {...props} />;
  }
  return <ToolsV43LayoutAuditPanels {...props} />;
};
