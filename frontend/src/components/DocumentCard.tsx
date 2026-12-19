import React from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileText,
  Loader2,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { DOC_TYPE_OPTIONS, type ClaimDocument, type DocType } from "../types";

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface DocumentCardProps {
  doc: ClaimDocument;
  busyLabel?: string;
  onChangeDocType: (docId: string, docType: DocType) => void;
  onRetry: (doc: ClaimDocument) => void;
  onPreview: (docId: string) => void;
  onDelete: (docId: string) => void;
  onInspectExtraction?: (docId: string) => void;
}

export const DocumentCard: React.FC<DocumentCardProps> = ({
  doc,
  busyLabel,
  onChangeDocType,
  onRetry,
  onPreview,
  onDelete,
  onInspectExtraction,
}) => {
  const isError = doc.status === "error";
  const isBusy =
    Boolean(busyLabel) ||
    doc.status === "classifying" ||
    doc.status === "extracting";
  const pleaseCheckCount =
    (doc.confirmed_extraction ?? doc.extraction)?.please_check_count ?? 0;

  const statusDisplay = busyLabel
    ? busyLabel
    : doc.status === "classifying"
      ? "Classifying…"
      : doc.status === "extracting"
        ? "Extracting…"
        : doc.status === "confirmed"
          ? "Confirmed"
          : doc.status === "extracted"
            ? "Extracted"
            : doc.status === "classified"
              ? "Classified"
              : "Uploaded";

  return (
    <div
      className={`soft-shadow rounded-xl bg-white p-5 transition-all sm:p-6 border ${
        isError
          ? "border-transparent border-l-4 border-l-rose-400"
          : "border-transparent hover:border-teal-100"
      }`}
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:gap-6">
        <div className="flex min-w-0 flex-1 items-start gap-4">
          <div
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
              isError
                ? "bg-rose-50 text-rose-500"
                : isBusy
                  ? "bg-amber-50 text-amber-600"
                  : "bg-slate-50 text-[#0F766E]"
            }`}
          >
            {isError ? (
              <AlertCircle className="h-6 w-6" />
            ) : isBusy ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : (
              <FileText className="h-6 w-6" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <p className="font-mono mb-1 truncate text-sm font-medium text-[#0F172A]">
              {doc.original_filename}
            </p>
            {!isError ? (
              <p className="text-xs font-medium tracking-tight text-slate-400">
                {formatBytes(doc.size_bytes)}
                {doc.summary_label && <> &bull; {doc.summary_label}</>}
                {doc.user_corrected_type && (
                  <span className="ml-1.5 text-[#0F766E]">
                    &bull; User-adjusted type
                  </span>
                )}
              </p>
            ) : (
              <p className="text-xs font-medium break-words text-rose-600">
                {doc.error_message || "Document processing failed."}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 sm:gap-8 lg:gap-10">
          <div className="flex flex-col">
            <label
              htmlFor={`card-doctype-${doc.id}`}
              className="mb-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase"
            >
              Document Type
            </label>
            <select
              id={`card-doctype-${doc.id}`}
              disabled={isBusy}
              value={doc.doc_type ?? "other"}
              onChange={(e) =>
                onChangeDocType(doc.id, e.target.value as DocType)
              }
              className="rounded-lg border border-[#E8ECEF] bg-slate-50 px-3 py-1.5 text-sm font-medium text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-teal-500/15 disabled:opacity-50"
            >
              {DOC_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col">
            <span className="mb-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
              {isError ? "Action Required" : "Status"}
            </span>
            {isError ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onRetry(doc)}
                className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-4 py-1 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
            ) : isBusy ? (
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {statusDisplay}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-600">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {statusDisplay}
                </span>
                {pleaseCheckCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700 border border-amber-200">
                    <AlertTriangle className="h-3 w-3" />
                    {pleaseCheckCount} Please check
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="ml-auto flex items-center gap-4">
            {(doc.confirmed_extraction || doc.extraction) &&
              onInspectExtraction && (
                <button
                  type="button"
                  onClick={() => onInspectExtraction(doc.id)}
                  className="text-xs font-bold text-[#0F766E] hover:underline sm:text-sm"
                >
                  {doc.status === "confirmed" ? "Edit / Review" : "Confirm Data"}
                </button>
              )}
            <button
              type="button"
              onClick={() => onPreview(doc.id)}
              title="Preview original file"
              className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-[#0F766E] sm:text-sm"
            >
              <Eye className="h-4 w-4" />
              <span className="hidden sm:inline">View</span>
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onDelete(doc.id)}
              title="Remove document"
              className="text-slate-300 transition-colors hover:text-rose-500 disabled:opacity-40"
            >
              <Trash2 className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
