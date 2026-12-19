import React from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  FileQuestion,
  FileText,
  Info,
  Loader2,
  RefreshCw,
  Wand2,
} from "lucide-react";
import { DOC_TYPE_OPTIONS, type ClaimDocument, type DocType } from "../types";

interface ClassifyStepProps {
  documents: ClaimDocument[];
  busyDocIds: Record<string, string>;
  onChangeDocType: (docId: string, docType: DocType) => void;
  onRetryDoc: (doc: ClaimDocument) => void;
  onPreviewDoc: (docId: string) => void;
  onBack: () => void;
  onContinue: () => void;
}

export const ClassifyStep: React.FC<ClassifyStepProps> = ({
  documents,
  busyDocIds,
  onChangeDocType,
  onRetryDoc,
  onPreviewDoc,
  onBack,
  onContinue,
}) => {
  const analyzedCount = documents.filter((d) => d.doc_type !== null).length;

  return (
    <div>
      <section className="soft-shadow mb-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white bg-white p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-teal-50 text-[#0F766E]">
            <Wand2 className="h-6 w-6" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-[#0F172A]">
              Review AI Classification
            </h2>
            <p className="text-sm text-slate-400">
              Verify or change the auto-detected document type before reviewing
              extracted fields.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-[#E8ECEF] bg-slate-50 px-4 py-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          <span className="text-xs font-bold tracking-wider text-slate-500 uppercase">
            {analyzedCount} of {documents.length} Classified
          </span>
        </div>
      </section>

      <div className="space-y-6">
        {documents.map((doc) => {
          const busyLabel = busyDocIds[doc.id];
          const isBusy =
            Boolean(busyLabel) ||
            doc.status === "classifying" ||
            doc.status === "extracting";
          const isError = doc.status === "error";
          const conf = doc.classification_confidence;

          const accentClass = isError
            ? "border-l-4 border-l-rose-400 hover:border-rose-100"
            : conf === "low"
              ? "border-l-4 border-l-rose-400 hover:border-rose-100"
              : conf === "medium"
                ? "border-l-4 border-l-amber-400 hover:border-amber-100"
                : "hover:border-emerald-100";

          return (
            <div
              key={doc.id}
              className={`soft-shadow rounded-xl border border-transparent bg-white p-6 transition-all ${accentClass}`}
            >
              <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:gap-8">
                <div className="flex min-w-0 flex-1 items-start gap-4">
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
                      isError || conf === "low"
                        ? "bg-rose-50 text-rose-500"
                        : conf === "medium"
                          ? "bg-amber-50 text-amber-500"
                          : "bg-emerald-50 text-emerald-600"
                    }`}
                  >
                    {isError ? (
                      <AlertCircle className="h-6 w-6" />
                    ) : conf === "medium" || conf === "low" ? (
                      <FileQuestion className="h-6 w-6" />
                    ) : (
                      <FileText className="h-6 w-6" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="font-mono mb-1.5 truncate text-sm font-medium text-[#0F172A]">
                      {doc.original_filename}
                    </p>

                    <div className="flex flex-wrap items-center gap-2">
                      {isBusy ? (
                        <span className="inline-flex items-center gap-1.5 rounded bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold tracking-tight text-amber-700 uppercase">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          {busyLabel || doc.status}
                        </span>
                      ) : isError ? (
                        <span className="inline-flex items-center gap-1 rounded bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold tracking-tight text-rose-600 uppercase">
                          Error ({doc.failed_stage || "processing"})
                        </span>
                      ) : conf ? (
                        <span
                          className={`inline-flex items-center gap-1 rounded px-2.5 py-0.5 text-[11px] font-bold tracking-tight uppercase ${
                            conf === "high"
                              ? "bg-emerald-50 text-emerald-600"
                              : conf === "medium"
                                ? "bg-amber-50 text-amber-600"
                                : "bg-rose-50 text-rose-600"
                          }`}
                        >
                          {conf} confidence
                        </span>
                      ) : null}

                      {doc.user_corrected_type && (
                        <span className="rounded bg-teal-50 px-2 py-0.5 text-[11px] font-bold text-[#0F766E]">
                          User-corrected
                        </span>
                      )}
                    </div>

                    {isError ? (
                      <p className="mt-3 text-xs leading-relaxed font-medium text-rose-600 break-words">
                        {doc.error_message || "Classification/extraction failed."}
                      </p>
                    ) : (
                      doc.summary_label && (
                        <p className="mt-3 flex items-center gap-1.5 text-xs leading-relaxed font-medium text-slate-400">
                          <Info className="h-3.5 w-3.5 shrink-0" />
                          <span>{doc.summary_label}</span>
                        </p>
                      )
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-6 sm:min-w-[300px]">
                  <div className="flex flex-1 flex-col">
                    <label
                      htmlFor={`cls-doctype-${doc.id}`}
                      className="mb-2 text-[10px] font-bold tracking-wider text-slate-400 uppercase"
                    >
                      Document Type (changes re-run extraction)
                    </label>
                    <select
                      id={`cls-doctype-${doc.id}`}
                      disabled={isBusy}
                      value={doc.doc_type ?? "other"}
                      onChange={(e) =>
                        onChangeDocType(doc.id, e.target.value as DocType)
                      }
                      className="rounded-lg border border-[#E8ECEF] bg-slate-50 px-4 py-2 text-sm font-medium text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-teal-500/15 disabled:opacity-50"
                    >
                      {DOC_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-4">
                    {isError && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onRetryDoc(doc)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Retry
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onPreviewDoc(doc.id)}
                      title="Preview file"
                      className="rounded-full bg-slate-50 p-2.5 text-slate-400 transition-colors hover:bg-teal-50 hover:text-[#0F766E]"
                    >
                      <Eye className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-14 flex flex-col items-center justify-between gap-6 border-t border-[#E8ECEF] pt-8 sm:mt-20 sm:flex-row sm:pt-10">
        <button
          id="nav-back-upload"
          type="button"
          onClick={onBack}
          className="flex w-full items-center justify-center gap-3 rounded-xl border border-[#E8ECEF] bg-white px-8 py-4 font-bold text-slate-600 transition-all hover:bg-slate-50 sm:w-auto"
        >
          <ArrowLeft className="h-4.5 w-4.5" />
          Back to Upload
        </button>

        <button
          id="nav-continue-extract"
          type="button"
          disabled={documents.length === 0}
          onClick={onContinue}
          className="soft-shadow flex w-full items-center justify-center gap-3 rounded-xl bg-[#0F766E] px-10 py-4 font-bold text-white transition-all hover:bg-[#0D5E58] disabled:opacity-40 sm:w-auto"
        >
          Continue to Confirm Data
          <ArrowRight className="h-4.5 w-4.5" />
        </button>
      </div>
    </div>
  );
};
