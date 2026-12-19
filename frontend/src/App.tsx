import React, { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { AlertCircle, RefreshCw } from "lucide-react";
import {
  buildDocumentPreviewUrl,
  classifyDocument,
  confirmAllDocuments,
  confirmDocument,
  deleteEntireCase,
  deleteSingleDocument,
  extractDocument,
  fetchCaseState,
  runCaseChecks,
  runPolicyClauseCheck,
  updateDocumentType,
  uploadDocumentFile,
} from "./api";
import { AppHeader } from "./components/AppHeader";
import { HospitalNoteModal } from "./components/HospitalNoteModal";
import { LandingPage } from "./components/LandingPage";
import {
  ProcessIndicator,
  type WorkflowStageItem,
} from "./components/ProcessIndicator";
import { TrustBanner } from "./components/TrustBanner";
import { ensureAnonymousUser } from "./firebase";
import { ChecksStep } from "./steps/ChecksStep";
import { ClassifyStep } from "./steps/ClassifyStep";
import { ConfirmStep } from "./steps/ConfirmStep";
import { SummaryStep } from "./steps/SummaryStep";
import { UploadStep } from "./steps/UploadStep";
import type {
  CaseState,
  ClaimDocument,
  DocType,
  StoredExtraction,
} from "./types";

type ActiveStepId = "upload" | "classify" | "confirm" | "checks" | "summary";

const STEP_TITLES: Record<ActiveStepId, string> = {
  upload: "Upload & Classify Documents",
  classify: "Review AI Classification",
  confirm: "Verify & Confirm Extracted Data",
  checks: "Claim Verification & Policy Clauses",
  summary: "Pre-Submission Claim Summary",
};

function runViewTransition(update: () => void): void {
  const docWithVT = document as Document & {
    startViewTransition?: (cb: () => void) => void;
  };
  if (typeof docWithVT.startViewTransition === "function") {
    docWithVT.startViewTransition(() => {
      flushSync(update);
    });
  } else {
    update();
  }
}

export const App: React.FC = () => {
  const [uid, setUid] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [caseState, setCaseState] = useState<CaseState | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [uploadingFiles, setUploadingFiles] = useState<string[]>([]);
  const [busyDocIds, setBusyDocIds] = useState<Record<string, string>>({});
  const [savingConfirm, setSavingConfirm] = useState(false);
  const [runningChecks, setRunningChecks] = useState(false);
  const [runningPolicyCheck, setRunningPolicyCheck] = useState(false);
  const [deletingCase, setDeletingCase] = useState(false);
  const [isHospitalNoteOpen, setIsHospitalNoteOpen] = useState(false);

  const [viewMode, setViewMode] = useState<"landing" | "workspace">("landing");
  const [activeStep, setActiveStep] = useState<ActiveStepId>("upload");
  const [selectedConfirmDocId, setSelectedConfirmDocId] = useState<
    string | null
  >(null);

  const navigateStep = useCallback((next: ActiveStepId) => {
    runViewTransition(() => {
      setViewMode("workspace");
      setActiveStep(next);
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    });
  }, []);

  const openLanding = useCallback(() => {
    runViewTransition(() => {
      setViewMode("landing");
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    });
  }, []);

  const enterWorkspace = useCallback(() => {
    runViewTransition(() => {
      setViewMode("workspace");
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    });
  }, []);

  const loadCase = useCallback(async () => {
    try {
      setGlobalError(null);
      const data = await fetchCaseState();
      setCaseState(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setGlobalError(msg);
    }
  }, []);

  useEffect(() => {
    const unsub = ensureAnonymousUser(
      (user) => {
        setUid(user.uid);
        setAuthError(null);
      },
      (err) => setAuthError(err)
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (uid) {
      void loadCase();
    }
  }, [uid, loadCase]);

  const upsertLocalDoc = useCallback((updatedDoc: ClaimDocument) => {
    setCaseState((prev) => {
      if (!prev) return prev;
      const idx = prev.documents.findIndex((d) => d.id === updatedDoc.id);
      const nextDocs =
        idx >= 0
          ? prev.documents.map((d) => (d.id === updatedDoc.id ? updatedDoc : d))
          : [...prev.documents, updatedDoc];
      return { ...prev, documents: nextDocs };
    });
  }, []);

  const runClassifyAndExtract = useCallback(
    async (docId: string, startFrom: "classify" | "extract" = "classify") => {
      try {
        if (startFrom === "classify") {
          setBusyDocIds((prev) => ({ ...prev, [docId]: "Classifying…" }));
          const classified = await classifyDocument(docId);
          upsertLocalDoc(classified);
        }

        setBusyDocIds((prev) => ({ ...prev, [docId]: "Extracting…" }));
        const extracted = await extractDocument(docId);
        upsertLocalDoc(extracted);
      } catch {
        await loadCase();
      } finally {
        setBusyDocIds((prev) => {
          const next = { ...prev };
          delete next[docId];
          return next;
        });
        await loadCase();
      }
    },
    [loadCase, upsertLocalDoc]
  );

  const handleFilesSelected = async (fileList: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setGlobalError(null);

    const uploadedDocs: ClaimDocument[] = [];
    for (const file of files) {
      setUploadingFiles((prev) => [...prev, file.name]);
      try {
        const uploadedDoc = await uploadDocumentFile(file);
        upsertLocalDoc(uploadedDoc);
        uploadedDocs.push(uploadedDoc);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setGlobalError(`Upload error (${file.name}): ${msg}`);
      } finally {
        setUploadingFiles((prev) => prev.filter((n) => n !== file.name));
      }
    }

    await Promise.all(
      uploadedDocs.map((doc) => runClassifyAndExtract(doc.id, "classify"))
    );
  };

  const handleOverrideDocType = async (docId: string, newType: DocType) => {
    setBusyDocIds((prev) => ({
      ...prev,
      [docId]: "Re-extracting…",
    }));
    try {
      const updated = await updateDocumentType(docId, newType, true);
      upsertLocalDoc(updated);
    } catch {
      await loadCase();
    } finally {
      setBusyDocIds((prev) => {
        const next = { ...prev };
        delete next[docId];
        return next;
      });
      await loadCase();
    }
  };

  const handleConfirmSingleDoc = async (
    docId: string,
    edited: StoredExtraction
  ) => {
    setSavingConfirm(true);
    setGlobalError(null);
    try {
      const updated = await confirmDocument(docId, edited);
      upsertLocalDoc(updated);
      await loadCase();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setGlobalError(`Failed to confirm document: ${msg}`);
    } finally {
      setSavingConfirm(false);
    }
  };

  const handleRunPolicyCheck = useCallback(async () => {
    setRunningPolicyCheck(true);
    try {
      const res = await runPolicyClauseCheck();
      setCaseState(res.case);
    } catch {
      await loadCase();
    } finally {
      setRunningPolicyCheck(false);
    }
  }, [loadCase]);

  const handleConfirmAllAndRunChecks = async (
    pendingDocId: string | null,
    pendingDraft: StoredExtraction | null
  ) => {
    setRunningChecks(true);
    setGlobalError(null);
    try {
      if (pendingDocId && pendingDraft) {
        await confirmDocument(pendingDocId, pendingDraft);
      }
      const afterConfirm = await confirmAllDocuments();
      const res = await runCaseChecks();
      setCaseState(res.case);
      navigateStep("checks");

      const hasPolicy = afterConfirm.documents.some(
        (d) => d.doc_type === "policy" && d.status === "confirmed"
      );
      if (hasPolicy) {
        void handleRunPolicyCheck();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setGlobalError(`Check execution error: ${msg}`);
    } finally {
      setRunningChecks(false);
    }
  };

  const handleRerunChecksOnly = async () => {
    setRunningChecks(true);
    setGlobalError(null);
    try {
      const afterConfirm = await confirmAllDocuments();
      const res = await runCaseChecks();
      setCaseState(res.case);
      const hasPolicy = afterConfirm.documents.some(
        (d) => d.doc_type === "policy" && d.status === "confirmed"
      );
      if (hasPolicy) {
        void handleRunPolicyCheck();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setGlobalError(`Re-check failed: ${msg}`);
    } finally {
      setRunningChecks(false);
    }
  };

  const handleRetryDoc = (doc: ClaimDocument) => {
    void runClassifyAndExtract(
      doc.id,
      doc.failed_stage === "extract" ? "extract" : "classify"
    );
  };

  const handleOpenPreview = async (docId: string) => {
    try {
      const url = await buildDocumentPreviewUrl(docId);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setGlobalError(`Could not open file preview: ${msg}`);
    }
  };

  const handleRemoveDoc = async (docId: string) => {
    try {
      await deleteSingleDocument(docId);
      await loadCase();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setGlobalError(`Delete failed: ${msg}`);
    }
  };

  const handleDeleteMyCase = async () => {
    if (
      !window.confirm(
        "Delete your entire claim case? This permanently removes all uploaded files and extracted records."
      )
    ) {
      return;
    }
    setDeletingCase(true);
    try {
      await deleteEntireCase();
      setSelectedConfirmDocId(null);
      navigateStep("upload");
      await loadCase();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setGlobalError(`Could not delete case: ${msg}`);
    } finally {
      setDeletingCase(false);
    }
  };

  const docs = caseState?.documents ?? [];

  useEffect(() => {
    if (docs.length === 0 && activeStep !== "upload") {
      setActiveStep("upload");
    }
  }, [docs.length, activeStep]);

  const anyClassifying = docs.some((d) => d.status === "classifying");
  const anyExtracting =
    docs.some((d) => d.status === "extracting") ||
    Object.keys(busyDocIds).length > 0;
  const allConfirmed =
    docs.length > 0 && docs.every((d) => d.status === "confirmed");

  const stages: WorkflowStageItem[] = [
    {
      id: "upload",
      stepNumber: 1,
      label: "Upload",
      unlocked: true,
      completed: docs.length > 0,
      busy: uploadingFiles.length > 0,
    },
    {
      id: "classify",
      stepNumber: 2,
      label: "Classify",
      unlocked: docs.length > 0,
      completed: docs.length > 0 && docs.every((d) => d.doc_type !== null),
      busy: anyClassifying,
    },
    {
      id: "confirm",
      stepNumber: 3,
      label: "Confirm Data",
      unlocked: docs.length > 0,
      completed: allConfirmed,
      busy: (anyExtracting && !anyClassifying) || savingConfirm,
    },
    {
      id: "checks",
      stepNumber: 4,
      label: "Checks & Policy",
      unlocked: Boolean(caseState?.checks_summary) || allConfirmed,
      completed:
        Boolean(caseState?.checks_summary) && !caseState?.checks_stale,
      busy: runningChecks || runningPolicyCheck,
    },
    {
      id: "summary",
      stepNumber: 5,
      label: "Summary",
      unlocked: Boolean(caseState?.checks_summary) && allConfirmed,
      completed:
        Boolean(caseState?.checks_summary) &&
        allConfirmed &&
        !caseState?.checks_stale,
    },
  ];

  if (viewMode === "landing") {
    return (
      <div className="flex min-h-screen flex-col bg-[#F8FAFC]">
        <TrustBanner />
        <LandingPage
          existingDocCount={docs.length}
          onStartWorkspace={enterWorkspace}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC]">
      <TrustBanner />

      <AppHeader
        uid={uid}
        pageTitle={STEP_TITLES[activeStep]}
        hasCaseData={docs.length > 0}
        deletingCase={deletingCase}
        onDeleteCase={() => void handleDeleteMyCase()}
        onLogoClick={openLanding}
      />

      <main
        style={{ viewTransitionName: "main-content" }}
        className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-8 sm:py-12"
      >
        <ProcessIndicator
          stages={stages}
          activeStageId={activeStep}
          onSelectStage={(id) => navigateStep(id as ActiveStepId)}
        />

        {(authError || globalError) && (
          <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div className="break-words">{authError || globalError}</div>
            </div>
            <button
              type="button"
              onClick={() => void loadCase()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        )}

        {activeStep === "upload" && (
          <UploadStep
            uid={uid}
            documents={docs}
            uploadingFiles={uploadingFiles}
            busyDocIds={busyDocIds}
            onFilesSelected={(fl) => void handleFilesSelected(fl)}
            onChangeDocType={(docId, t) => void handleOverrideDocType(docId, t)}
            onRetryDoc={handleRetryDoc}
            onPreviewDoc={(docId) => void handleOpenPreview(docId)}
            onDeleteDoc={(docId) => void handleRemoveDoc(docId)}
            onInspectExtraction={(docId) => {
              setSelectedConfirmDocId(docId);
              navigateStep("confirm");
            }}
            onContinue={() => navigateStep("classify")}
          />
        )}

        {activeStep === "classify" && (
          <ClassifyStep
            documents={docs}
            busyDocIds={busyDocIds}
            onChangeDocType={(docId, t) => void handleOverrideDocType(docId, t)}
            onRetryDoc={handleRetryDoc}
            onPreviewDoc={(docId) => void handleOpenPreview(docId)}
            onBack={() => navigateStep("upload")}
            onContinue={() => navigateStep("confirm")}
          />
        )}

        {activeStep === "confirm" && (
          <ConfirmStep
            documents={docs}
            selectedDocId={selectedConfirmDocId}
            busyDocIds={busyDocIds}
            savingConfirm={savingConfirm}
            runningChecks={runningChecks}
            onSelectDoc={(docId) => setSelectedConfirmDocId(docId)}
            onRetryDoc={handleRetryDoc}
            onPreviewDoc={(docId) => void handleOpenPreview(docId)}
            onConfirmSingleDoc={handleConfirmSingleDoc}
            onConfirmAllAndRunChecks={handleConfirmAllAndRunChecks}
            onBack={() => navigateStep("classify")}
          />
        )}

        {activeStep === "checks" && (
          <ChecksStep
            checksSummary={caseState?.checks_summary ?? null}
            policyCheck={caseState?.policy_check ?? null}
            totalIssuesLeft={caseState?.total_issues_left ?? 0}
            checksStale={Boolean(caseState?.checks_stale)}
            documents={docs}
            runningChecks={runningChecks}
            runningPolicyCheck={runningPolicyCheck}
            onRerunChecks={handleRerunChecksOnly}
            onRunPolicyCheck={handleRunPolicyCheck}
            onPreviewDoc={(docId) => void handleOpenPreview(docId)}
            onTargetedRecheckSuccess={(res) => setCaseState(res.case)}
            onJumpToDocumentConfirm={(filename) => {
              const target = docs.find((d) => d.original_filename === filename);
              if (target) {
                setSelectedConfirmDocId(target.id);
              }
              navigateStep("confirm");
            }}
            onOpenHospitalNote={() => setIsHospitalNoteOpen(true)}
            onContinueToSummary={() => navigateStep("summary")}
            onBack={() => navigateStep("confirm")}
          />
        )}

        {activeStep === "summary" && (
          <SummaryStep
            metrics={caseState?.summary_metrics}
            deletingCase={deletingCase}
            onOpenHospitalNote={() => setIsHospitalNoteOpen(true)}
            onDeleteCase={() => void handleDeleteMyCase()}
            onBackToChecks={() => navigateStep("checks")}
          />
        )}

        <HospitalNoteModal
          isOpen={isHospitalNoteOpen}
          onClose={() => setIsHospitalNoteOpen(false)}
        />
      </main>

      <div className="h-12 lg:hidden" />
    </div>
  );
};

export default App;
