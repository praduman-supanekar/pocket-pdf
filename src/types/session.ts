import type { PdfInspection } from '../core/pdfEngine';
import type { PrivacyReceipt } from '../core/privacyProof';

export type NavSection = 'studio' | 'features' | 'reader' | 'pipeline' | 'receipts' | 'metadata';

export interface LoadedPdfFile {
  id: string;
  name: string;
  bytes: Uint8Array;
  sha256: string;
  inspection: PdfInspection;
  isDemo?: boolean;
  isEncrypted?: boolean;
}

export interface SessionReceiptEntry {
  id: string;
  filename: string;
  bytes: Uint8Array;
  receipt: PrivacyReceipt;
  extraNotes?: string[];
}

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: string;
  tone: ToastTone;
  title: string;
  detail?: string;
}
