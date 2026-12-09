import React from 'react';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import type { ToolId } from './toolRegistry';
import { ToolsV41BuildersPanels } from './ToolsV41BuildersPanels';
import { ToolsV41OpsPanels } from './ToolsV41OpsPanels';

export const V41_BUILDERS_IDS: ToolId[] = [
  'barcodeStamper',
  'qrBadgeMaker',
  'modernImageToPdf',
  'officeDocBuilder',
  'academicBuilder',
];

export const V41_OPS_IDS: ToolId[] = [
  'pdfLayersLab',
  'perspectiveDewarp',
  'selectiveDpiDownsampler',
  'pdfaArchivalConverter',
  'smartBatchRenamer',
  'watermarkScrubber',
  'autoHyperlinkDetector',
];

export const V41_TOOL_IDS: ToolId[] = [...V41_BUILDERS_IDS, ...V41_OPS_IDS];

interface ToolsV41PanelsProps {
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

export const ToolsV41Panels: React.FC<ToolsV41PanelsProps> = (props) => {
  if (V41_BUILDERS_IDS.includes(props.activeToolId)) {
    return (
      <ToolsV41BuildersPanels
        activeToolId={props.activeToolId}
        primaryFile={props.primaryFile}
        onChainOutput={props.onChainOutput}
        onRecordReceipt={props.onRecordReceipt}
        onNotify={props.onNotify}
      />
    );
  }
  return <ToolsV41OpsPanels {...props} />;
};
