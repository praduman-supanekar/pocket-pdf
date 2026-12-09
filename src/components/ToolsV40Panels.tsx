import React from 'react';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import type { ToolId } from './toolRegistry';
import { ToolsV40CorePanels } from './ToolsV40CorePanels';
import { ToolsV40PrintFormsPanels } from './ToolsV40PrintFormsPanels';

export const V40_CORE_IDS: ToolId[] = [
  'reverseOddEven',
  'vectorStampStudio',
  'pdfToDocx',
  'csvJsonToPdf',
  'realAnnotator',
  'whiteoutTextBox',
];

export const V40_PRINT_FORMS_IDS: ToolId[] = [
  'stepAndRepeat',
  'prepressMarksGutter',
  'acroFormMailMerge',
  'acroFormSchemaCloner',
  'accessibilityFixer',
  'einkDyslexiaOptimizer',
];

export const V40_TOOL_IDS: ToolId[] = [...V40_CORE_IDS, ...V40_PRINT_FORMS_IDS];

interface ToolsV40PanelsProps {
  activeToolId: ToolId;
  primaryFile: LoadedPdfFile | null;
  onLoadCustomDemoPdfs: (
    items: Array<{ name: string; bytes: Uint8Array; isDemo: boolean }>
  ) => Promise<void>;
  onChainOutput: (bytes: Uint8Array, name: string) => Promise<void>;
  onRecordReceipt: (entry: SessionReceiptEntry) => void;
  onNotify: (tone: ToastTone, title: string, detail?: string) => void;
}

export const ToolsV40Panels: React.FC<ToolsV40PanelsProps> = (props) => {
  if (V40_CORE_IDS.includes(props.activeToolId)) {
    return (
      <ToolsV40CorePanels
        activeToolId={props.activeToolId}
        primaryFile={props.primaryFile}
        onChainOutput={props.onChainOutput}
        onRecordReceipt={props.onRecordReceipt}
        onNotify={props.onNotify}
      />
    );
  }
  return <ToolsV40PrintFormsPanels {...props} />;
};
