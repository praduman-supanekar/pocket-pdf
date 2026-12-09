import React from 'react';
import type { ToolId } from './toolRegistry';
import { ToolsV50ConvertScanPanels } from './ToolsV50ConvertScanPanels';
import { ToolsV50EditLayoutPanels, type ToolsV50PanelProps } from './ToolsV50EditLayoutPanels';

const V50_EDIT_LAYOUT_IDS: ToolId[] = [
  'vectorShapeCallout',
  'imageOverlayStamper',
  'darkModeInverter',
  'pageBorderFrame',
  'pageDuplicatorDivider',
  'safePrintMarginShrinker',
  'compactHandoutGrid',
];

const ToolsV50Panels: React.FC<ToolsV50PanelProps> = (props) => {
  if (V50_EDIT_LAYOUT_IDS.includes(props.activeToolId)) {
    return <ToolsV50EditLayoutPanels {...props} />;
  }
  return <ToolsV50ConvertScanPanels {...props} />;
};

export default ToolsV50Panels;
