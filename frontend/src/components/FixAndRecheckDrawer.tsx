import React, { useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  Check,
  ExternalLink,
  FileUp,
  Loader2,
  RefreshCw,
  X,
} from "lucide-react";
import {
  classifyDocument,
  confirmDocument,
  extractDocument,
  runTargetedRecheck,
  updateDocumentType,
  uploadDocumentFile,
} from "../api";
import {
  DOC_TYPE_OPTIONS,
  type ClaimDocument,
  type DocType,
  type RuleFlag,
  type StoredExtraction,
  type TargetedRecheckResponse,
} from "../types";
import { CameraCaptureModal } from "./CameraCaptureModal";

interface FixAndRecheckDrawerProps {
  flag: RuleFlag;
  onClose: () => void;
  onPreviewDoc: (docId: string) => void;
  onRecheckCompleted: (result: TargetedRecheckResponse, flagTitle: string) => void;
}

export const FixAndRecheckDrawer: React.FC<FixAndRecheckDrawerProps> = ({
  flag,
  onClose,
  onPreviewDoc,
  onRecheckCompleted,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);

  const [stage, setStage] = useState<
    "idle" | "uploading" | "extracting" | "confirm_ready" | "rechecking" | "error"
  >("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploadedDoc, setUploadedDoc] = useState<ClaimDocument | null>(null);
  const [draft, setDraft] = useState<StoredExtraction | null>(null);
  const [stillOpenWarning, setStillOpenWarning] = useState<string | null>(null);

  const expectedLabel =
    DOC_TYPE_OPTIONS.find((o) => o.value === flag.missing_doc_type)?.label ??
    "Missing Document";

  const handleFile = async (file: File) => {
    setErrorMsg(null);
    setStillOpenWarning(null);
    setStage("uploading");
    try {
      const up = await uploadDocumentFile(file);
      setUploadedDoc(up);
      setStage("extracting");

      const classified = await classifyDocument(up.id);
      let finalDoc: ClaimDocument;
      if (
        flag.missing_doc_type &&
        classified.doc_type === "other" &&
        flag.missing_doc_type !== "other"
      ) {
        finalDoc = await updateDocumentType(up.id, flag.missing_doc_type, true);
      } else {
        finalDoc = await extractDocument(up.id);
      }

      setUploadedDoc(finalDoc);
      setDraft(
        finalDoc.extraction ? structuredClone(finalDoc.extraction) : null
      );
      setStage("confirm_ready");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
      setStage("error");
    }
  };

  const handleChangeDocType = async (newType: DocType) => {
    if (!uploadedDoc) return;
    setErrorMsg(null);
    setStage("extracting");
    try {
      const updated = await updateDocumentType(uploadedDoc.id, newType, true);
      setUploadedDoc(updated);
      setDraft(updated.extraction ? structuredClone(updated.extraction) : null);
      setStage("confirm_ready");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
      setStage("error");
    }
  };

  const handleConfirmAndRecheck = async () => {
    if (!uploadedDoc || !draft) return;
    setErrorMsg(null);
    setStillOpenWarning(null);
    setStage("rechecking");
    try {
      await confirmDocument(uploadedDoc.id, draft);
      const res = await runTargetedRecheck(uploadedDoc.id, flag.id);
      if (res.target_flag_cleared) {
        onRecheckCompleted(res, flag.title);
      } else {
        onRecheckCompleted(res, flag.title);
        setStillOpenWarning(
          `Flag still open — the confirmed document was checked against [${res.rechecked_domains.join(", ")}], ` +
            "but did not clear this issue (verify bill number, amount, or medicine details)."
        );
        setStage("confirm_ready");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
      setStage("error");
    }
  };

  const updateDraftString = (
    key:
      | "patient_name"
      | "document_date"
      | "bill_number"
      | "receipt_number"
      | "linked_bill_number"
      | "policy_number",
    val: string
  ) => {
    if (!draft) return;
    setDraft({
      ...draft,
      [key]: {
        ...draft[key],
        value: val === "" ? null : val,
        status: val === "" ? "not_present" : "read",
      },
    });
  };

  const updateDraftNumber = (
    key: "total_amount" | "paid_amount",
    raw: string
  ) => {
    if (!draft) return;
    const trimmed = raw.trim();
    const num = trimmed === "" ? null : Number(trimmed);
    setDraft({
      ...draft,
      [key]: {
        ...draft[key],
        value: num !== null && Number.isFinite(num) ? num : null,
        status: num !== null && Number.isFinite(num) ? "read" : "not_present",
      },
    });
  };

  return (
    <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50/35 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[#0F766E]">
          Fix &amp; Targeted Recheck — Upload {expectedLabel}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-slate-400 hover:bg-white hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {stage === "idle" && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-bold text-white hover:bg-[#0D5E58]"
          >
            <FileUp className="h-3.5 w-3.5" />
            Select {expectedLabel} (PDF / Photo)
          </button>

          <button
            type="button"
            onClick={() => setIsCameraOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-[#E8ECEF] bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Camera className="h-3.5 w-3.5 text-[#0F766E]" />
            Use Camera
          </button>

          <CameraCaptureModal
            isOpen={isCameraOpen}
            onClose={() => setIsCameraOpen(false)}
            onCaptureFile={(captured) => void handleFile(captured)}
          />
        </div>
      )}

      {(stage === "uploading" ||
        stage === "extracting" ||
        stage === "rechecking") && (
        <div className="mt-3 flex items-center gap-2.5 rounded-lg bg-white px-4 py-3 text-xs font-semibold text-[#0F766E] border border-teal-100">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>
            {stage === "uploading"
              ? "Uploading missing document…"
              : stage === "extracting"
                ? "Classifying & extracting structured data…"
                : "Confirming paper & rechecking affected rules only…"}
          </span>
        </div>
      )}

      {stage === "error" && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span className="break-words">{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (uploadedDoc && !draft) {
                void handleChangeDocType(
                  uploadedDoc.doc_type ?? flag.missing_doc_type ?? "other"
                );
              } else {
                setStage("idle");
              }
            }}
            className="inline-flex items-center gap-1 rounded bg-rose-600 px-3 py-1.5 font-bold text-white hover:bg-rose-700"
          >
            <RefreshCw className="h-3 w-3" />
            Retry
          </button>
        </div>
      )}

      {stillOpenWarning && (
        <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">
          {stillOpenWarning}
        </div>
      )}

      {stage === "confirm_ready" && uploadedDoc && draft && (
        <div className="mt-3 space-y-3 rounded-lg border border-[#E8ECEF] bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-[#0F172A]">
                {uploadedDoc.original_filename}
              </span>
              <select
                value={uploadedDoc.doc_type ?? "other"}
                onChange={(e) =>
                  void handleChangeDocType(e.target.value as DocType)
                }
                className="rounded border border-[#E8ECEF] bg-slate-50 px-2.5 py-1 text-xs font-semibold text-[#0F172A]"
              >
                {DOC_TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => onPreviewDoc(uploadedDoc.id)}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#0F766E] hover:underline"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              View File
            </button>
          </div>

          <p className="text-[11px] font-medium text-slate-500">
            Confirm the extracted details below (checks run strictly on
            human-confirmed values):
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase">
                Patient Name
              </label>
              <input
                type="text"
                value={draft.patient_name.value ?? ""}
                placeholder="null"
                onChange={(e) =>
                  updateDraftString("patient_name", e.target.value)
                }
                className="mt-1 w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#0F172A]"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase">
                Document Date
              </label>
              <input
                type="text"
                value={draft.document_date.value ?? ""}
                placeholder="YYYY-MM-DD"
                onChange={(e) =>
                  updateDraftString("document_date", e.target.value)
                }
                className="font-mono mt-1 w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#0F172A]"
              />
            </div>

            {uploadedDoc.doc_type === "policy" ? (
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase">
                  Policy Number
                </label>
                <input
                  type="text"
                  value={draft.policy_number.value ?? ""}
                  placeholder="Policy #"
                  onChange={(e) =>
                    updateDraftString("policy_number", e.target.value)
                  }
                  className="font-mono mt-1 w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#0F172A]"
                />
              </div>
            ) : (
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase">
                  Receipt / Bill #
                </label>
                <input
                  type="text"
                  value={
                    (uploadedDoc.doc_type === "receipt"
                      ? draft.receipt_number.value
                      : draft.bill_number.value) ?? ""
                  }
                  placeholder="Identifier"
                  onChange={(e) =>
                    updateDraftString(
                      uploadedDoc.doc_type === "receipt"
                        ? "receipt_number"
                        : "bill_number",
                      e.target.value
                    )
                  }
                  className="font-mono mt-1 w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#0F172A]"
                />
              </div>
            )}

            {uploadedDoc.doc_type === "receipt" && (
              <>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase">
                    Linked Bill Number
                  </label>
                  <input
                    type="text"
                    value={draft.linked_bill_number.value ?? ""}
                    placeholder="e.g. LCP-8820"
                    onChange={(e) =>
                      updateDraftString("linked_bill_number", e.target.value)
                    }
                    className="font-mono mt-1 w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase">
                    Paid Amount (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={draft.paid_amount.value ?? ""}
                    placeholder="0.00"
                    onChange={(e) =>
                      updateDraftNumber("paid_amount", e.target.value)
                    }
                    className="font-mono mt-1 w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#0F172A]"
                  />
                </div>
              </>
            )}

            {(uploadedDoc.doc_type === "hospital_bill" ||
              uploadedDoc.doc_type === "pharmacy_bill") && (
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase">
                  Total Amount (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={draft.total_amount.value ?? ""}
                  placeholder="0.00"
                  onChange={(e) =>
                    updateDraftNumber("total_amount", e.target.value)
                  }
                  className="font-mono mt-1 w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#0F172A]"
                />
              </div>
            )}
          </div>

          {draft.medicines.length > 0 && (
            <div className="rounded bg-slate-50 p-2.5 text-xs text-slate-600">
              <strong className="font-semibold text-slate-800">
                Medicines read ({draft.medicines.length}):{" "}
              </strong>
              {draft.medicines
                .map((m) => m.name || "null")
                .join(", ")}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setStage("idle")}
              className="rounded-lg border border-[#E8ECEF] bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Upload Different File
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmAndRecheck()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-bold text-white hover:bg-[#0D5E58]"
            >
              <Check className="h-3.5 w-3.5" />
              Confirm Paper &amp; Recheck This Issue
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
