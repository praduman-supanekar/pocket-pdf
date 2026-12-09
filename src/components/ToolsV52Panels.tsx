import React from 'react';
import {
  ToolsV52LayoutTextPanels,
  type ToolsV52PanelProps,
} from './ToolsV52LayoutTextPanels';
import { ToolsV52PreflightStudyPanels } from './ToolsV52PreflightStudyPanels';

const LAYOUT_TEXT_IDS = new Set([
  'pageLabelNumberingStudio',
  'viewerPreferencesStudio',
  'batchWatermarkStamperZip',
  'headerFooterCropStripper',
  'vectorLineGridNotebook',
  'pdfToPlainTextCleaner',
  'keywordRegexRedactionAudit',
]);

const ToolsV52Panels: React.FC<ToolsV52PanelProps> = (props) => {
  if (LAYOUT_TEXT_IDS.has(props.activeToolId)) {
    return <ToolsV52LayoutTextPanels {...props} />;
  }
  return <ToolsV52PreflightStudyPanels {...props} />;
};

export default ToolsV52Panels;
