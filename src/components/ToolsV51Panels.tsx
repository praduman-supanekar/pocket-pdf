import React from 'react';
import type { ToolId } from './toolRegistry';
import { ToolsV51AuditExtractPanels } from './ToolsV51AuditExtractPanels';
import {
  ToolsV51SecurityReviewPanels,
  type ToolsV51PanelProps,
} from './ToolsV51SecurityReviewPanels';

const V51_SECURITY_REVIEW_IDS: ToolId[] = [
  'permissionLockInspector',
  'steganographyTextWatermark',
  'signatureFieldPlacer',
  'formFieldRenamerBulk',
  'annotationSummaryExporter',
  'annotationFlattenerBaker',
  'structuralSchemaDiff',
];

const ToolsV51Panels: React.FC<ToolsV51PanelProps> = (props) => {
  if (V51_SECURITY_REVIEW_IDS.includes(props.activeToolId)) {
    return <ToolsV51SecurityReviewPanels {...props} />;
  }
  return <ToolsV51AuditExtractPanels {...props} />;
};

export default ToolsV51Panels;
