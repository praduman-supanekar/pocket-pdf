import React from 'react';
import {
  ToolsV53WorkflowDocsPanels,
  type ToolsV53PanelProps,
} from './ToolsV53WorkflowDocsPanels';
import { ToolsV53AuditBatchPanels } from './ToolsV53AuditBatchPanels';

const WORKFLOW_DOCS_IDS = new Set([
  'pdfMacroWorkflowRunner',
  'batchPdfMergerCoverDivider',
  'pdfPageGridThumbnailSheet',
  'pdfPosterBannerBlueprint',
  'legalRedlineClauseComparer',
  'pdfDigitalEvidencePackager',
  'businessProposalBriefBuilder',
]);

const ToolsV53Panels: React.FC<ToolsV53PanelProps> = (props) => {
  if (WORKFLOW_DOCS_IDS.has(props.activeToolId)) {
    return <ToolsV53WorkflowDocsPanels {...props} />;
  }
  return <ToolsV53AuditBatchPanels {...props} />;
};

export default ToolsV53Panels;
