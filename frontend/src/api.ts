import { getFreshIdToken } from "./firebase";
import type {
  CaseState,
  ChecksSummary,
  ClaimDocument,
  DocType,
  HospitalNoteResponse,
  NoteLanguage,
  PolicyCheckSummary,
  StoredExtraction,
  TargetedRecheckResponse,
} from "./types";

async function authedRequest<T>(
  url: string,
  init: RequestInit = {}
): Promise<T> {
  const token = await getFreshIdToken();
  const headers = new Headers(init.headers || {});
  headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(url, { ...init, headers });
  if (!res.ok) {
    let detail = `HTTP ${res.status} ${res.statusText}`;
    try {
      const errJson = await res.json();
      if (errJson?.detail) {
        detail =
          typeof errJson.detail === "string"
            ? errJson.detail
            : JSON.stringify(errJson.detail);
      }
    } catch {
      detail = `HTTP ${res.status} ${res.statusText}`;
    }
    throw new Error(detail);
  }
  return (await res.json()) as T;
}

export async function fetchCaseState(): Promise<CaseState> {
  return authedRequest<CaseState>("/api/case");
}

export async function uploadDocumentFile(file: File): Promise<ClaimDocument> {
  const form = new FormData();
  form.append("file", file);
  const res = await authedRequest<{ document: ClaimDocument }>(
    "/api/documents/upload",
    {
      method: "POST",
      body: form,
    }
  );
  return res.document;
}

export async function classifyDocument(docId: string): Promise<ClaimDocument> {
  const res = await authedRequest<{ document: ClaimDocument }>(
    `/api/documents/${docId}/classify`,
    { method: "POST" }
  );
  return res.document;
}

export async function extractDocument(docId: string): Promise<ClaimDocument> {
  const res = await authedRequest<{ document: ClaimDocument }>(
    `/api/documents/${docId}/extract`,
    { method: "POST" }
  );
  return res.document;
}

export async function updateDocumentType(
  docId: string,
  docType: DocType,
  reExtract = true
): Promise<ClaimDocument> {
  const res = await authedRequest<{ document: ClaimDocument }>(
    `/api/documents/${docId}/doc-type`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ doc_type: docType, re_extract: reExtract }),
    }
  );
  return res.document;
}

export async function confirmDocument(
  docId: string,
  confirmedExtraction: StoredExtraction
): Promise<ClaimDocument> {
  const res = await authedRequest<{ document: ClaimDocument }>(
    `/api/documents/${docId}/confirm`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmed_extraction: confirmedExtraction }),
    }
  );
  return res.document;
}

export async function confirmAllDocuments(): Promise<CaseState> {
  return authedRequest<CaseState>("/api/case/confirm-all", {
    method: "POST",
  });
}

export async function runCaseChecks(): Promise<{
  checks_summary: ChecksSummary;
  case: CaseState;
}> {
  return authedRequest<{ checks_summary: ChecksSummary; case: CaseState }>(
    "/api/case/run-checks",
    { method: "POST" }
  );
}

export async function runPolicyClauseCheck(): Promise<{
  policy_check: PolicyCheckSummary;
  case: CaseState;
}> {
  return authedRequest<{ policy_check: PolicyCheckSummary; case: CaseState }>(
    "/api/case/run-policy-check",
    { method: "POST" }
  );
}

export async function runTargetedRecheck(
  docId: string,
  targetFlagId?: string
): Promise<TargetedRecheckResponse> {
  return authedRequest<TargetedRecheckResponse>("/api/case/recheck-targeted", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      doc_id: docId,
      target_flag_id: targetFlagId ?? null,
    }),
  });
}

export async function generateHospitalNote(
  language: NoteLanguage
): Promise<HospitalNoteResponse> {
  return authedRequest<HospitalNoteResponse>("/api/case/hospital-note", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ language }),
  });
}

async function downloadPdfEndpoint(
  endpoint: string,
  filename: string
): Promise<void> {
  const token = await getFreshIdToken();
  const res = await fetch(endpoint, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    let detail = `HTTP ${res.status} ${res.statusText}`;
    try {
      const errJson = await res.json();
      if (errJson?.detail) {
        detail =
          typeof errJson.detail === "string"
            ? errJson.detail
            : JSON.stringify(errJson.detail);
      }
    } catch {
      detail = `HTTP ${res.status} ${res.statusText}`;
    }
    throw new Error(detail);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export async function downloadClaimSummaryPdf(): Promise<void> {
  return downloadPdfEndpoint(
    "/api/case/summary-pdf",
    "claimsaathi_summary.pdf"
  );
}

export async function downloadCompiledClaimPacketPdf(): Promise<void> {
  return downloadPdfEndpoint(
    "/api/case/claim-packet-pdf",
    "claimsaathi_claim_packet.pdf"
  );
}

export async function deleteSingleDocument(docId: string): Promise<void> {
  await authedRequest(`/api/documents/${docId}`, { method: "DELETE" });
}

export async function deleteEntireCase(): Promise<{
  deleted_documents: number;
  deleted_files: number;
}> {
  return authedRequest("/api/case", { method: "DELETE" });
}

export async function buildDocumentPreviewUrl(docId: string): Promise<string> {
  const token = await getFreshIdToken();
  return `/api/documents/${docId}/file?token=${encodeURIComponent(token)}`;
}
