from __future__ import annotations

import asyncio
import datetime as dt
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles

from backend.auth import verify_bearer_uid
from backend.config import ROOT_DIR, settings
from backend.gemini_service import (
    check_single_policy_clauses,
    classify_document,
    count_please_check_fields,
    draft_hospital_request_note,
    extract_document,
)
from backend.pdf_summary import (
    compute_case_summary_metrics,
    generate_claim_summary_pdf,
    generate_compiled_claim_packet_pdf,
)
from backend.rules_engine import (
    build_confirmed_policy_context,
    run_deterministic_checks,
    run_targeted_recheck,
)
from backend.schemas import (
    DOC_TYPE_LABELS,
    ChecksSummary,
    ConfirmDocumentRequest,
    DocType,
    HospitalNoteRequest,
    PolicyCheckSummary,
    StoredExtraction,
    TargetedRecheckRequest,
    UpdateDocTypeRequest,
)
from backend.storage import (
    delete_entire_case,
    delete_single_document,
    get_case_state,
    get_document_file_path,
    get_document_or_404,
    mark_case_checks_stale,
    save_case_checks_summary,
    save_case_policy_check,
    save_uploaded_file,
    update_document_fields,
)

app = FastAPI(
    title="ClaimSaathi API",
    description="AI reads, code checks, you decide.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://localhost:8000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _utc_now_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat()


def _normalize_confirmed_payload(
    confirmed: StoredExtraction, doc_type: DocType, source_filename: str
) -> StoredExtraction:
    scalar_names = (
        "patient_name",
        "hospital_or_issuer_name",
        "admission_date",
        "discharge_date",
        "document_date",
        "bill_number",
        "receipt_number",
        "linked_bill_number",
        "policy_number",
        "subtotal_amount",
        "discount_amount",
        "tax_amount",
        "total_amount",
        "paid_amount",
    )
    for name in scalar_names:
        field_obj = getattr(confirmed, name)
        if isinstance(field_obj.value, str):
            stripped = field_obj.value.strip()
            field_obj.value = stripped if stripped else None
        if field_obj.value is not None and field_obj.status != "read":
            field_obj.status = "read"

    for item in confirmed.items:
        if isinstance(item.description, str):
            item.description = item.description.strip() or None
        if item.description is not None and item.amount is not None:
            item.unreadable = False

    for med in confirmed.medicines:
        if isinstance(med.name, str):
            med.name = med.name.strip() or None
        if med.name is not None:
            med.unreadable = False

    confirmed.source_file = source_filename
    confirmed.please_check_count = count_please_check_fields(confirmed, doc_type)
    return confirmed


@app.get("/api/health")
async def health_check() -> dict[str, Any]:
    return {
        "status": "ok",
        "storage_mode": "gcs" if settings.USE_CLOUD_STORAGE else "local",
        "max_file_size_mb": settings.MAX_FILE_SIZE_BYTES // (1024 * 1024),
        "doc_types": DOC_TYPE_LABELS,
    }


@app.get("/api/client-config")
async def public_firebase_client_config() -> dict[str, str]:
    return {
        "apiKey": settings.VITE_FIREBASE_API_KEY,
        "authDomain": settings.VITE_FIREBASE_AUTH_DOMAIN,
        "projectId": settings.VITE_FIREBASE_PROJECT_ID or settings.FIREBASE_PROJECT_ID,
        "storageBucket": settings.VITE_FIREBASE_STORAGE_BUCKET or settings.FIREBASE_STORAGE_BUCKET,
        "messagingSenderId": settings.VITE_FIREBASE_MESSAGING_SENDER_ID,
        "appId": settings.VITE_FIREBASE_APP_ID,
    }


@app.get("/api/case")
async def read_case(uid: str = Depends(verify_bearer_uid)) -> dict[str, Any]:
    state = await asyncio.to_thread(get_case_state, uid)
    state["summary_metrics"] = compute_case_summary_metrics(state)
    return state


@app.post("/api/documents/upload")
async def upload_document(
    file: UploadFile = File(...),
    uid: str = Depends(verify_bearer_uid),
) -> dict[str, Any]:
    raw_bytes = await file.read()
    filename = file.filename or "upload"
    doc_record = await asyncio.to_thread(save_uploaded_file, uid, filename, raw_bytes)
    return {"document": doc_record}


@app.post("/api/documents/{doc_id}/classify")
async def classify_uploaded_document(
    doc_id: str,
    uid: str = Depends(verify_bearer_uid),
) -> dict[str, Any]:
    doc_record = await asyncio.to_thread(get_document_or_404, uid, doc_id)
    file_path = await asyncio.to_thread(get_document_file_path, uid, doc_record)

    await asyncio.to_thread(
        update_document_fields,
        uid,
        doc_id,
        {"status": "classifying", "error_message": None, "failed_stage": None},
    )

    try:
        cls_result = await asyncio.to_thread(
            classify_document,
            file_path,
            doc_record["mime_type"],
        )
    except Exception as exc:
        err_msg = f"Classification failed ({type(exc).__name__}): {exc}"
        updated_err = await asyncio.to_thread(
            update_document_fields,
            uid,
            doc_id,
            {
                "status": "error",
                "failed_stage": "classify",
                "error_message": err_msg,
            },
        )
        raise HTTPException(status_code=502, detail=updated_err["error_message"]) from exc

    effective_type = (
        doc_record["doc_type"]
        if doc_record.get("user_corrected_type") and doc_record.get("doc_type")
        else cls_result.doc_type
    )

    updated = await asyncio.to_thread(
        update_document_fields,
        uid,
        doc_id,
        {
            "status": "classified",
            "detected_doc_type": cls_result.doc_type,
            "doc_type": effective_type,
            "classification_confidence": cls_result.confidence,
            "summary_label": cls_result.summary_label,
            "error_message": None,
            "failed_stage": None,
        },
    )
    return {"document": updated}


@app.post("/api/documents/{doc_id}/extract")
async def extract_uploaded_document(
    doc_id: str,
    uid: str = Depends(verify_bearer_uid),
) -> dict[str, Any]:
    doc_record = await asyncio.to_thread(get_document_or_404, uid, doc_id)
    file_path = await asyncio.to_thread(get_document_file_path, uid, doc_record)

    doc_type: DocType = doc_record.get("doc_type") or doc_record.get("detected_doc_type") or "other"

    await asyncio.to_thread(
        update_document_fields,
        uid,
        doc_id,
        {
            "status": "extracting",
            "doc_type": doc_type,
            "confirmed_extraction": None,
            "confirmed_at": None,
            "error_message": None,
            "failed_stage": None,
        },
    )

    try:
        extraction = await asyncio.to_thread(
            extract_document,
            file_path,
            doc_record["mime_type"],
            doc_type,
            doc_record["original_filename"],
        )
    except Exception as exc:
        err_msg = f"Extraction failed ({type(exc).__name__}): {exc}"
        updated_err = await asyncio.to_thread(
            update_document_fields,
            uid,
            doc_id,
            {
                "status": "error",
                "failed_stage": "extract",
                "error_message": err_msg,
            },
        )
        raise HTTPException(status_code=502, detail=updated_err["error_message"]) from exc

    updated = await asyncio.to_thread(
        update_document_fields,
        uid,
        doc_id,
        {
            "status": "extracted",
            "doc_type": doc_type,
            "extraction": extraction.model_dump(),
            "confirmed_extraction": None,
            "confirmed_at": None,
            "error_message": None,
            "failed_stage": None,
        },
    )
    await asyncio.to_thread(mark_case_checks_stale, uid)
    return {"document": updated}


@app.patch("/api/documents/{doc_id}/doc-type")
async def override_document_type(
    doc_id: str,
    payload: UpdateDocTypeRequest,
    uid: str = Depends(verify_bearer_uid),
) -> dict[str, Any]:
    doc_record = await asyncio.to_thread(get_document_or_404, uid, doc_id)
    file_path = await asyncio.to_thread(get_document_file_path, uid, doc_record)

    updated = await asyncio.to_thread(
        update_document_fields,
        uid,
        doc_id,
        {
            "doc_type": payload.doc_type,
            "user_corrected_type": True,
            "confirmed_extraction": None,
            "confirmed_at": None,
            "error_message": None,
            "failed_stage": None,
        },
    )
    await asyncio.to_thread(mark_case_checks_stale, uid)

    if not payload.re_extract:
        return {"document": updated}

    await asyncio.to_thread(
        update_document_fields,
        uid,
        doc_id,
        {"status": "extracting"},
    )

    try:
        extraction = await asyncio.to_thread(
            extract_document,
            file_path,
            doc_record["mime_type"],
            payload.doc_type,
            doc_record["original_filename"],
        )
    except Exception as exc:
        err_msg = f"Re-extraction failed ({type(exc).__name__}): {exc}"
        updated_err = await asyncio.to_thread(
            update_document_fields,
            uid,
            doc_id,
            {
                "status": "error",
                "failed_stage": "extract",
                "error_message": err_msg,
            },
        )
        raise HTTPException(status_code=502, detail=updated_err["error_message"]) from exc

    final_doc = await asyncio.to_thread(
        update_document_fields,
        uid,
        doc_id,
        {
            "status": "extracted",
            "extraction": extraction.model_dump(),
            "confirmed_extraction": None,
            "confirmed_at": None,
            "error_message": None,
            "failed_stage": None,
        },
    )
    return {"document": final_doc}


@app.put("/api/documents/{doc_id}/confirm")
async def confirm_document_extraction(
    doc_id: str,
    payload: ConfirmDocumentRequest,
    uid: str = Depends(verify_bearer_uid),
) -> dict[str, Any]:
    doc_record = await asyncio.to_thread(get_document_or_404, uid, doc_id)
    doc_type: DocType = doc_record.get("doc_type") or "other"

    normalized = _normalize_confirmed_payload(
        payload.confirmed_extraction,
        doc_type,
        doc_record["original_filename"],
    )

    updated = await asyncio.to_thread(
        update_document_fields,
        uid,
        doc_id,
        {
            "status": "confirmed",
            "confirmed_extraction": normalized.model_dump(),
            "confirmed_at": _utc_now_iso(),
            "error_message": None,
            "failed_stage": None,
        },
    )
    await asyncio.to_thread(mark_case_checks_stale, uid)
    return {"document": updated}


@app.post("/api/case/confirm-all")
async def confirm_all_extracted_documents(
    uid: str = Depends(verify_bearer_uid),
) -> dict[str, Any]:
    state = await asyncio.to_thread(get_case_state, uid)
    documents = state["documents"]
    if not documents:
        raise HTTPException(status_code=400, detail="No documents uploaded in this case.")

    not_ready = [
        d["original_filename"]
        for d in documents
        if d.get("status") not in ("extracted", "confirmed")
        or not (d.get("confirmed_extraction") or d.get("extraction"))
    ]
    if not_ready:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Cannot confirm all documents while {len(not_ready)} file(s) are still "
                f"processing or in error: {', '.join(not_ready)}"
            ),
        )

    now = _utc_now_iso()
    for d in documents:
        if d.get("status") == "confirmed" and d.get("confirmed_extraction"):
            continue
        raw_ext = StoredExtraction.model_validate(d["extraction"])
        doc_type: DocType = d.get("doc_type") or "other"
        normalized = _normalize_confirmed_payload(raw_ext, doc_type, d["original_filename"])
        await asyncio.to_thread(
            update_document_fields,
            uid,
            d["id"],
            {
                "status": "confirmed",
                "confirmed_extraction": normalized.model_dump(),
                "confirmed_at": now,
            },
        )

    await asyncio.to_thread(mark_case_checks_stale, uid)
    state = await asyncio.to_thread(get_case_state, uid)
    state["summary_metrics"] = compute_case_summary_metrics(state)
    return state


@app.post("/api/case/run-checks")
async def execute_case_checks(
    uid: str = Depends(verify_bearer_uid),
) -> dict[str, Any]:
    state = await asyncio.to_thread(get_case_state, uid)
    documents = state["documents"]
    if not documents:
        raise HTTPException(status_code=400, detail="Upload and confirm documents before running checks.")

    unconfirmed = [d["original_filename"] for d in documents if d.get("status") != "confirmed"]
    if unconfirmed:
        raise HTTPException(
            status_code=400,
            detail=(
                f"All uploaded documents must be confirmed before running checks. "
                f"Unconfirmed ({len(unconfirmed)}): {', '.join(unconfirmed)}"
            ),
        )

    summary = run_deterministic_checks(documents)
    summary_dict = summary.model_dump()
    await asyncio.to_thread(save_case_checks_summary, uid, summary_dict)
    updated_state = await asyncio.to_thread(get_case_state, uid)
    updated_state["summary_metrics"] = compute_case_summary_metrics(updated_state)
    return {"checks_summary": summary_dict, "case": updated_state}


async def _run_policy_clause_check_internal(uid: str, documents: list[dict[str, Any]]) -> PolicyCheckSummary:
    now = _utc_now_iso()
    policy_docs = [
        d for d in documents if d.get("doc_type") == "policy" and d.get("status") == "confirmed"
    ]
    if not policy_docs:
        no_pol = PolicyCheckSummary(
            ran_at=now,
            status="no_policy_uploaded",
            policy_source_file=None,
            summary_note="No confirmed insurance policy document in this case yet.",
            flags=[],
            error_message=None,
        )
        await asyncio.to_thread(save_case_policy_check, uid, no_pol.model_dump())
        return no_pol

    policy_doc = policy_docs[-1]
    policy_path = await asyncio.to_thread(get_document_file_path, uid, policy_doc)
    confirmed_context = build_confirmed_policy_context(documents)

    try:
        result = await asyncio.to_thread(
            check_single_policy_clauses,
            policy_path,
            policy_doc["mime_type"],
            policy_doc["original_filename"],
            confirmed_context,
            now,
        )
        await asyncio.to_thread(save_case_policy_check, uid, result.model_dump())
        return result
    except Exception as exc:
        err_msg = f"Policy clause check failed ({type(exc).__name__}): {exc}"
        err_summary = PolicyCheckSummary(
            ran_at=now,
            status="error",
            policy_source_file=policy_doc["original_filename"],
            summary_note="Policy clause check encountered an error.",
            flags=[],
            error_message=err_msg,
        )
        await asyncio.to_thread(save_case_policy_check, uid, err_summary.model_dump())
        raise HTTPException(status_code=502, detail=err_msg) from exc


@app.post("/api/case/run-policy-check")
async def execute_policy_clause_check(
    uid: str = Depends(verify_bearer_uid),
) -> dict[str, Any]:
    state = await asyncio.to_thread(get_case_state, uid)
    documents = state["documents"]
    if not documents:
        raise HTTPException(status_code=400, detail="Upload and confirm documents first.")

    unconfirmed = [d["original_filename"] for d in documents if d.get("status") != "confirmed"]
    if unconfirmed:
        raise HTTPException(
            status_code=400,
            detail=f"Confirm all uploaded documents before checking policy clauses: {', '.join(unconfirmed)}",
        )

    policy_result = await _run_policy_clause_check_internal(uid, documents)
    updated_state = await asyncio.to_thread(get_case_state, uid)
    updated_state["summary_metrics"] = compute_case_summary_metrics(updated_state)
    return {"policy_check": policy_result.model_dump(), "case": updated_state}


@app.post("/api/case/recheck-targeted")
async def execute_targeted_recheck(
    payload: TargetedRecheckRequest,
    uid: str = Depends(verify_bearer_uid),
) -> dict[str, Any]:
    state = await asyncio.to_thread(get_case_state, uid)
    documents = state["documents"]
    if not documents:
        raise HTTPException(status_code=400, detail="No documents in case.")

    unconfirmed = [d["original_filename"] for d in documents if d.get("status") != "confirmed"]
    if unconfirmed:
        raise HTTPException(
            status_code=400,
            detail=f"Please confirm all uploaded documents before rechecking: {', '.join(unconfirmed)}",
        )

    changed_doc = await asyncio.to_thread(get_document_or_404, uid, payload.doc_id)
    changed_doc_type: DocType = changed_doc.get("doc_type") or "other"

    prev_raw = state.get("checks_summary")
    prev_summary = ChecksSummary.model_validate(prev_raw) if prev_raw else None

    updated_summary, domain_labels = run_targeted_recheck(
        documents, changed_doc_type, prev_summary
    )
    await asyncio.to_thread(save_case_checks_summary, uid, updated_summary.model_dump())

    policy_rechecked = False
    has_confirmed_policy = any(
        d.get("doc_type") == "policy" and d.get("status") == "confirmed" for d in documents
    )
    if has_confirmed_policy and changed_doc_type in ("policy", "hospital_bill", "pharmacy_bill"):
        policy_rechecked = True
        domain_labels = [*domain_labels, "Policy Clause Analysis"]
        updated_summary.last_rechecked_domains = domain_labels
        await asyncio.to_thread(save_case_checks_summary, uid, updated_summary.model_dump())
        await _run_policy_clause_check_internal(uid, documents)

    final_state = await asyncio.to_thread(get_case_state, uid)
    final_state["summary_metrics"] = compute_case_summary_metrics(final_state)
    remaining_code_ids = {f["id"] for f in (final_state.get("checks_summary") or {}).get("flags", [])}
    remaining_policy_ids = {f["id"] for f in (final_state.get("policy_check") or {}).get("flags", [])}
    all_remaining_ids = remaining_code_ids | remaining_policy_ids

    target_cleared = (
        (payload.target_flag_id not in all_remaining_ids)
        if payload.target_flag_id
        else False
    )

    return {
        "target_flag_cleared": target_cleared,
        "rechecked_domains": domain_labels,
        "policy_rechecked": policy_rechecked,
        "total_issues_left": final_state["total_issues_left"],
        "checks_summary": final_state["checks_summary"],
        "policy_check": final_state["policy_check"],
        "case": final_state,
    }


@app.post("/api/case/hospital-note")
async def create_hospital_request_note(
    payload: HospitalNoteRequest,
    uid: str = Depends(verify_bearer_uid),
) -> dict[str, Any]:
    state = await asyncio.to_thread(get_case_state, uid)
    metrics = compute_case_summary_metrics(state)
    if metrics["confirmed_count"] == 0:
        raise HTTPException(
            status_code=400,
            detail="Confirm your uploaded documents before drafting a hospital request note.",
        )

    code_flags = metrics["code_flags"]
    policy_flags = metrics["policy_flags"]
    issue_count = len(code_flags) + len(policy_flags)

    case_context = {
        "patient_name": metrics["patient_name"],
        "hospital_name": metrics["hospital_name"],
        "policy_number": metrics["policy_number"],
        "confirmed_bills": metrics["bill_rows"],
        "open_issues_to_resolve": [
            {
                "title": fl["title"],
                "source_file": fl["source_file"],
                "extracted_line": fl["extracted_line"],
                "reason": fl["reason"],
                "requested_action": fl["next_action"],
            }
            for fl in code_flags
        ]
        + [
            {
                "title": pf["title"],
                "source_file": pf["billed_source_file"],
                "extracted_line": pf["billed_line"],
                "reason": pf["reason"],
                "requested_action": pf["next_action"],
            }
            for pf in policy_flags
        ],
    }

    try:
        note = await asyncio.to_thread(
            draft_hospital_request_note,
            payload.language,
            case_context,
            issue_count,
        )
        return note.model_dump()
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Failed to draft hospital request note ({type(exc).__name__}): {exc}",
        ) from exc


@app.get("/api/case/summary-pdf")
async def download_claim_summary_pdf(
    uid: str = Depends(verify_bearer_uid),
) -> Response:
    state = await asyncio.to_thread(get_case_state, uid)
    metrics = compute_case_summary_metrics(state)
    if metrics["confirmed_count"] == 0:
        raise HTTPException(
            status_code=400,
            detail="Confirm at least one document before downloading the claim summary PDF.",
        )

    pdf_bytes = await asyncio.to_thread(generate_claim_summary_pdf, state)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": 'attachment; filename="claimsaathi_summary.pdf"'
        },
    )


@app.get("/api/case/claim-packet-pdf")
async def download_compiled_claim_packet_pdf(
    uid: str = Depends(verify_bearer_uid),
) -> Response:
    state = await asyncio.to_thread(get_case_state, uid)
    confirmed_docs = [
        d
        for d in state.get("documents", [])
        if d.get("status") == "confirmed" and d.get("confirmed_extraction")
    ]
    if not confirmed_docs:
        raise HTTPException(
            status_code=400,
            detail="Confirm your uploaded documents before generating the claim packet PDF.",
        )

    confirmed_files: list[tuple[dict[str, Any], Path]] = []
    for doc_meta in confirmed_docs:
        fpath = await asyncio.to_thread(get_document_file_path, uid, doc_meta)
        confirmed_files.append((doc_meta, fpath))

    try:
        packet_bytes = await asyncio.to_thread(
            generate_compiled_claim_packet_pdf, state, confirmed_files
        )
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to compile merged claim packet PDF: {exc}",
        ) from exc

    return Response(
        content=packet_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": 'attachment; filename="claimsaathi_claim_packet.pdf"'
        },
    )


@app.get("/api/documents/{doc_id}/file")
async def download_or_preview_document(
    doc_id: str,
    uid: str = Depends(verify_bearer_uid),
) -> FileResponse:
    doc_record = await asyncio.to_thread(get_document_or_404, uid, doc_id)
    file_path = await asyncio.to_thread(get_document_file_path, uid, doc_record)
    return FileResponse(
        path=str(file_path),
        media_type=doc_record["mime_type"],
        filename=doc_record["original_filename"],
        content_disposition_type="inline",
    )


@app.delete("/api/documents/{doc_id}")
async def remove_document(
    doc_id: str,
    uid: str = Depends(verify_bearer_uid),
) -> dict[str, Any]:
    await asyncio.to_thread(delete_single_document, uid, doc_id)
    return {"deleted": True, "doc_id": doc_id}


@app.delete("/api/case")
async def wipe_my_case(uid: str = Depends(verify_bearer_uid)) -> dict[str, Any]:
    summary = await asyncio.to_thread(delete_entire_case, uid)
    return {"deleted": True, **summary}


_dist_dir: Path = ROOT_DIR / "frontend" / "dist"
if _dist_dir.exists():
    app.mount("/", StaticFiles(directory=str(_dist_dir), html=True), name="frontend")
