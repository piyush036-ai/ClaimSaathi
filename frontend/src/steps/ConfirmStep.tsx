import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  RotateCcw,
  Zap,
} from "lucide-react";
import { EditableExtractionForm } from "../components/EditableExtractionForm";
import {
  DOC_TYPE_OPTIONS,
  type ClaimDocument,
  type StoredExtraction,
} from "../types";

interface ConfirmStepProps {
  documents: ClaimDocument[];
  selectedDocId: string | null;
  busyDocIds: Record<string, string>;
  savingConfirm: boolean;
  runningChecks: boolean;
  onSelectDoc: (docId: string) => void;
  onRetryDoc: (doc: ClaimDocument) => void;
  onPreviewDoc: (docId: string) => void;
  onConfirmSingleDoc: (docId: string, edited: StoredExtraction) => Promise<void>;
  onConfirmAllAndRunChecks: (
    pendingDocId: string | null,
    pendingDraft: StoredExtraction | null
  ) => Promise<void>;
  onBack: () => void;
}

export const ConfirmStep: React.FC<ConfirmStepProps> = ({
  documents,
  selectedDocId,
  busyDocIds,
  savingConfirm,
  runningChecks,
  onSelectDoc,
  onRetryDoc,
  onPreviewDoc,
  onConfirmSingleDoc,
  onConfirmAllAndRunChecks,
  onBack,
}) => {
  const activeDoc =
    documents.find((d) => d.id === selectedDocId) ?? documents[0] ?? null;

  const [localDraft, setLocalDraft] = useState<StoredExtraction | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    if (!activeDoc) {
      setLocalDraft(null);
      setIsDirty(false);
      return;
    }
    const base = activeDoc.confirmed_extraction ?? activeDoc.extraction;
    setLocalDraft(base ? structuredClone(base) : null);
    setIsDirty(false);
  }, [
    activeDoc?.id,
    activeDoc?.updated_at,
    activeDoc?.status,
    activeDoc,
  ]);

  const confirmedCount = documents.filter(
    (d) => d.status === "confirmed"
  ).length;
  const hasErrorsOrProcessing = documents.some(
    (d) => d.status === "error" || d.status === "classifying" || d.status === "extracting"
  );

  const totalPleaseCheck = documents.reduce((sum, d) => {
    const ext = d.confirmed_extraction ?? d.extraction;
    return sum + (ext?.please_check_count ?? 0);
  }, 0);

  const handleSaveCurrent = async () => {
    if (!activeDoc || !localDraft) return;
    await onConfirmSingleDoc(activeDoc.id, localDraft);
    setIsDirty(false);
  };

  const handleResetToAiRead = () => {
    if (!activeDoc?.extraction) return;
    setLocalDraft(structuredClone(activeDoc.extraction));
    setIsDirty(true);
  };

  return (
    <div>
      <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl">
            Verify &amp; Confirm Extracted Data
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Edit any misread values and confirm your documents. Verification
            checks run strictly on confirmed data.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 rounded-lg border border-[#E8ECEF] bg-white px-3.5 py-2 text-xs font-bold text-slate-600">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            {confirmedCount} / {documents.length} Confirmed
          </div>

          {totalPleaseCheck > 0 && (
            <div className="inline-flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-800">
              <Zap className="h-4 w-4 text-amber-500" />
              {totalPleaseCheck} Please check
            </div>
          )}
        </div>
      </div>

      {documents.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2">
          {documents.map((doc) => {
            const isSelected = activeDoc?.id === doc.id;
            const ext = doc.confirmed_extraction ?? doc.extraction;
            const checkCount = ext?.please_check_count ?? 0;
            const docLabel =
              DOC_TYPE_OPTIONS.find((o) => o.value === doc.doc_type)?.label ??
              "Document";

            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => onSelectDoc(doc.id)}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-left text-xs font-semibold transition-all ${
                  isSelected
                    ? "soft-shadow border-[#0F766E] bg-[#0F766E] text-white"
                    : "border-[#E8ECEF] bg-white text-slate-600 hover:border-teal-200"
                }`}
              >
                {doc.status === "confirmed" && (
                  <CheckCircle2
                    className={`h-3.5 w-3.5 shrink-0 ${
                      isSelected ? "text-emerald-300" : "text-emerald-600"
                    }`}
                  />
                )}
                <span className="font-mono max-w-[170px] truncate">
                  {doc.original_filename}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] ${
                    isSelected
                      ? "bg-white/15 text-white"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {docLabel}
                </span>
                {doc.status === "error" && (
                  <AlertCircle
                    className={`h-3.5 w-3.5 ${
                      isSelected ? "text-rose-200" : "text-rose-500"
                    }`}
                  />
                )}
                {checkCount > 0 && (
                  <span
                    className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      isSelected
                        ? "bg-amber-300 text-amber-950"
                        : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    <AlertTriangle className="h-2.5 w-2.5" />
                    {checkCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {activeDoc && (
        <div>
          <div className="soft-shadow mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white bg-white px-5 py-4">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <p className="font-mono text-sm font-semibold text-[#0F172A]">
                  {activeDoc.original_filename}
                </p>
                {activeDoc.summary_label && (
                  <p className="text-xs text-slate-400">
                    {activeDoc.summary_label}
                  </p>
                )}
              </div>

              {activeDoc.status === "confirmed" && !isDirty ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 border border-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Confirmed by You
                </span>
              ) : isDirty ? (
                <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 border border-amber-200">
                  Unsaved edits — click Confirm Document
                </span>
              ) : (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                  Awaiting confirmation
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {activeDoc.confirmed_extraction && (
                <button
                  type="button"
                  onClick={handleResetToAiRead}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8ECEF] bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset to AI Read
                </button>
              )}

              <button
                type="button"
                onClick={() => onPreviewDoc(activeDoc.id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8ECEF] bg-slate-50 px-3.5 py-2 text-xs font-bold text-[#0F766E] hover:bg-teal-50"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                View Original File
              </button>

              {localDraft && (
                <button
                  type="button"
                  disabled={savingConfirm || runningChecks}
                  onClick={() => void handleSaveCurrent()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-bold text-white hover:bg-[#0D5E58] disabled:opacity-50"
                >
                  {savingConfirm ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  {activeDoc.status === "confirmed" && !isDirty
                    ? "Re-Confirm Document"
                    : "Save & Confirm Document"}
                </button>
              )}
            </div>
          </div>

          {(busyDocIds[activeDoc.id] ||
            activeDoc.status === "classifying" ||
            activeDoc.status === "extracting") && (
            <div className="soft-shadow mb-6 flex items-center justify-center gap-3 rounded-xl border border-white bg-white p-10 text-sm font-semibold text-[#0F766E]">
              <Loader2 className="h-5 w-5 animate-spin" />
              {busyDocIds[activeDoc.id] ||
                "Extracting structured JSON fields…"}
            </div>
          )}

          {activeDoc.status === "error" && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900">
              <div className="max-w-2xl break-words">
                <strong className="font-bold">Extraction Error: </strong>
                {activeDoc.error_message || "Extraction failed."}
              </div>
              <button
                type="button"
                onClick={() => onRetryDoc(activeDoc)}
                className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
              >
                <RefreshCw className="h-4 w-4" />
                Retry Extraction
              </button>
            </div>
          )}

          {localDraft && (
            <EditableExtractionForm
              draft={localDraft}
              docType={activeDoc.doc_type ?? "other"}
              onChange={(next) => {
                setLocalDraft(next);
                setIsDirty(true);
              }}
            />
          )}
        </div>
      )}

      <div className="mt-14 flex flex-col items-center justify-between gap-6 border-t border-[#E8ECEF] pt-8 sm:mt-20 sm:flex-row sm:pt-10">
        <button
          id="nav-back-btn"
          type="button"
          onClick={onBack}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E8ECEF] bg-white px-8 py-4 text-sm font-bold text-slate-600 transition-colors hover:bg-slate-50 sm:w-auto"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Classification
        </button>

        <button
          id="cta-confirm-run-checks"
          type="button"
          disabled={
            documents.length === 0 ||
            hasErrorsOrProcessing ||
            savingConfirm ||
            runningChecks
          }
          onClick={() =>
            void onConfirmAllAndRunChecks(
              isDirty && activeDoc ? activeDoc.id : null,
              isDirty ? localDraft : null
            )
          }
          className="soft-shadow flex w-full items-center justify-center gap-3 rounded-xl bg-[#0F766E] px-10 py-4 font-bold text-white transition-all hover:bg-[#0D5E58] disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
        >
          {runningChecks ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              Confirming &amp; Running Code Checks…
            </>
          ) : (
            <>
              Confirm All &amp; Run Code Checks
              <ArrowRight className="h-5 w-5" />
            </>
          )}
        </button>
      </div>
    </div>
  );
};
