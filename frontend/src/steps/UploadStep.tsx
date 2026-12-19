import React, { useRef, useState } from "react";
import {
  ArrowRight,
  Camera,
  Loader2,
  Lock,
  PlusCircle,
  UploadCloud,
} from "lucide-react";
import { CameraCaptureModal } from "../components/CameraCaptureModal";
import { DocumentCard, formatBytes } from "../components/DocumentCard";
import type { ClaimDocument, DocType } from "../types";

interface UploadStepProps {
  uid: string | null;
  documents: ClaimDocument[];
  uploadingFiles: string[];
  busyDocIds: Record<string, string>;
  onFilesSelected: (files: FileList | File[] | null) => void;
  onChangeDocType: (docId: string, docType: DocType) => void;
  onRetryDoc: (doc: ClaimDocument) => void;
  onPreviewDoc: (docId: string) => void;
  onDeleteDoc: (docId: string) => void;
  onInspectExtraction: (docId: string) => void;
  onContinue: () => void;
}

export const UploadStep: React.FC<UploadStepProps> = ({
  uid,
  documents,
  uploadingFiles,
  busyDocIds,
  onFilesSelected,
  onChangeDocType,
  onRetryDoc,
  onPreviewDoc,
  onDeleteDoc,
  onInspectExtraction,
  onContinue,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const totalBytes = documents.reduce((acc, d) => acc + d.size_bytes, 0);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (!uid) return;
    onFilesSelected(e.dataTransfer.files);
  };

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`soft-shadow soft-shadow-hover group mb-10 rounded-xl border bg-white p-8 text-center transition-all sm:mb-12 sm:p-12 ${
          isDragging
            ? "border-[#0F766E] bg-teal-50/30"
            : "border-white"
        }`}
      >
        <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-teal-50/60 text-[#0F766E] transition-transform duration-300 group-hover:scale-105 sm:mb-8 sm:h-24 sm:w-24">
          <UploadCloud className="h-10 w-10 opacity-85 sm:h-12 sm:w-12" />
        </div>

        <h2 className="font-display mb-3 text-xl font-bold text-[#0F172A] sm:text-2xl">
          Drop documents here
        </h2>
        <p className="mx-auto mb-8 max-w-md text-[15px] leading-relaxed text-slate-400 sm:mb-10">
          Upload your policy, hospital bills, discharge summary, prescriptions,
          and payment receipts as PDF or phone photos (JPG, PNG — max 15 MB per
          file).
        </p>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          className="hidden"
          onChange={(e) => {
            onFilesSelected(e.target.files);
            e.target.value = "";
          }}
        />

        <div className="flex flex-col items-center justify-center gap-4 sm:flex-row sm:gap-5">
          <button
            id="upload-select-file"
            type="button"
            disabled={!uid}
            onClick={() => fileInputRef.current?.click()}
            className="soft-shadow flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#0F766E] px-9 py-3.5 font-semibold text-white transition-all hover:bg-[#0D5E58] disabled:opacity-50 sm:w-auto"
          >
            <PlusCircle className="h-5 w-5" />
            Select PDF / Photos
          </button>

          <button
            id="upload-camera"
            type="button"
            disabled={!uid}
            onClick={() => setIsCameraOpen(true)}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-[#E8ECEF] bg-white px-9 py-3.5 font-semibold text-slate-600 transition-all hover:bg-slate-50 disabled:opacity-50 sm:w-auto"
          >
            <Camera className="h-5 w-5" />
            Use Camera
          </button>
        </div>

        <CameraCaptureModal
          isOpen={isCameraOpen}
          onClose={() => setIsCameraOpen(false)}
          onCaptureFile={(capturedFile) => onFilesSelected([capturedFile])}
        />

        {uploadingFiles.length > 0 && (
          <div className="mt-6 inline-flex items-center gap-2 rounded-full bg-amber-50 px-4 py-1.5 text-xs font-bold text-amber-700">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Uploading {uploadingFiles.join(", ")}…
          </div>
        )}
      </div>

      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8ECEF] pb-4">
          <h3 className="flex items-center gap-3 font-bold text-[#0F172A]">
            Documents Uploaded
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-500">
              {documents.length}
            </span>
          </h3>
          <span className="text-[11px] font-medium tracking-widest text-slate-400 uppercase">
            Total Size: {formatBytes(totalBytes)}
          </span>
        </div>

        {documents.length === 0 ? (
          <div className="soft-shadow rounded-xl border border-white bg-white p-8 text-center text-sm text-slate-400">
            No files uploaded yet. Upload your claim documents above to run
            auto-classification and structured extraction.
          </div>
        ) : (
          documents.map((doc) => (
            <DocumentCard
              key={doc.id}
              doc={doc}
              busyLabel={busyDocIds[doc.id]}
              onChangeDocType={onChangeDocType}
              onRetry={onRetryDoc}
              onPreview={onPreviewDoc}
              onDelete={onDeleteDoc}
              onInspectExtraction={onInspectExtraction}
            />
          ))
        )}
      </div>

      <div className="mt-14 flex flex-col items-center justify-between gap-6 border-t border-[#E8ECEF] pt-8 sm:mt-20 sm:flex-row sm:pt-10">
        <div className="flex items-center gap-2 text-xs text-slate-400 sm:text-sm">
          <Lock className="h-4 w-4 shrink-0 text-slate-300" />
          <span>
            Isolated to your anonymous session &bull; Document text is treated
            strictly as data, never logged.
          </span>
        </div>

        <button
          id="cta-proceed-btn"
          type="button"
          disabled={documents.length === 0}
          onClick={onContinue}
          className="soft-shadow flex w-full items-center justify-center gap-3 rounded-xl bg-[#0F766E] px-10 py-4 font-bold text-white transition-all hover:bg-[#0D5E58] disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
        >
          Continue to Classify
          <ArrowRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
};
