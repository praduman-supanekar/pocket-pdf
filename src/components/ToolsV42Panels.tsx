import React from 'react';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import type { ToolId } from './toolRegistry';
import { ToolsV42ForensicsUtilityPanels } from './ToolsV42ForensicsUtilityPanels';
import { ToolsV42SecurityLegalPanels } from './ToolsV42SecurityLegalPanels';

export const V42_SECURITY_LEGAL_IDS: ToolId[] = [
  'padesCryptoSigner',
  'formCalcEngine',
  'legalExhibitBinder',
  'contractRiskHighlighter',
  'forensicsTimelineLab',
  'linearizeCleanRebuild',
];

export const V42_FORENSICS_UTILITY_IDS: ToolId[] = [
  'cadScaleGridOverlay',
  'antiLeakTiledWatermark',
  'tocOutlineExtractor',
  'readabilityStatsLab',
  'bilingualParallelBuilder',
  'smartChunkSplitterZip',
];

export const V42_TOOL_IDS: ToolId[] = [
  ...V42_SECURITY_LEGAL_IDS,
  ...V42_FORENSICS_UTILITY_IDS,
];

interface ToolsV42PanelsProps {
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

export const ToolsV42Panels: React.FC<ToolsV42PanelsProps> = (props) => {
  if (V42_SECURITY_LEGAL_IDS.includes(props.activeToolId)) {
    return <ToolsV42SecurityLegalPanels {...props} />;
  }
  return <ToolsV42ForensicsUtilityPanels {...props} />;
};
