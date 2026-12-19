from __future__ import annotations

import datetime as dt
import re
import shutil
import uuid
from pathlib import Path
from typing import Any

from fastapi import HTTPException, status
from firebase_admin import storage as fb_storage

from backend.auth import get_firebase_app, get_firestore_client
from backend.config import settings


def _utc_now_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat()


def _safe_uid(uid: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]", "", uid)
    if not cleaned or cleaned != uid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid user identifier.",
        )
    return cleaned


def _get_gcs_bucket():
    if not settings.USE_CLOUD_STORAGE or not settings.FIREBASE_STORAGE_BUCKET:
        return None
    get_firebase_app()
    return fb_storage.bucket(settings.FIREBASE_STORAGE_BUCKET)


def detect_and_validate_file(filename: str, raw_bytes: bytes) -> tuple[str, str]:
    if not raw_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty (0 bytes).",
        )

    if len(raw_bytes) > settings.MAX_FILE_SIZE_BYTES:
        max_mb = settings.MAX_FILE_SIZE_BYTES // (1024 * 1024)
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds the {max_mb} MB limit.",
        )

    ext = Path(filename or "").suffix.lower()
    if ext not in settings.ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file extension. Only PDF, JPG, JPEG, and PNG files are allowed.",
        )

    if raw_bytes.startswith(b"%PDF-"):
        return "application/pdf", ".pdf"
    if raw_bytes.startswith(b"\xff\xd8\xff"):
        return "image/jpeg", ".jpg"
    if raw_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png", ".png"

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="File header does not match a valid PDF, JPEG, or PNG document.",
    )


def get_user_upload_dir(uid: str) -> Path:
    safe = _safe_uid(uid)
    base = settings.UPLOAD_ROOT.resolve()
    user_dir = (base / safe).resolve()
    if not user_dir.is_relative_to(base):
        raise HTTPException(status_code=400, detail="Invalid upload path.")
    user_dir.mkdir(parents=True, exist_ok=True)
    return user_dir


def save_uploaded_file(uid: str, original_filename: str, raw_bytes: bytes) -> dict[str, Any]:
    mime_type, ext = detect_and_validate_file(original_filename, raw_bytes)
    doc_id = uuid.uuid4().hex[:16]
    safe = _safe_uid(uid)
    user_dir = get_user_upload_dir(uid)

    stored_name = f"{doc_id}{ext}"
    file_path = (user_dir / stored_name).resolve()
    if not file_path.is_relative_to(user_dir):
        raise HTTPException(status_code=400, detail="Invalid target path.")

    file_path.write_bytes(raw_bytes)

    gcs_object_path: str | None = None
    bucket = _get_gcs_bucket()
    if bucket is not None:
        gcs_object_path = f"cases/{safe}/{stored_name}"
        blob = bucket.blob(gcs_object_path)
        blob.upload_from_string(raw_bytes, content_type=mime_type)

    clean_display_name = Path(original_filename or f"document{ext}").name[:180]
    now = _utc_now_iso()

    db = get_firestore_client()
    case_ref = db.collection("cases").document(uid)
    case_snap = case_ref.get()
    if not case_snap.exists:
        case_ref.set(
            {
                "uid": uid,
                "created_at": now,
                "updated_at": now,
                "checks_summary": None,
                "policy_check": None,
                "checks_stale": False,
            }
        )
    else:
        case_ref.set({"uid": uid, "updated_at": now, "checks_stale": True}, merge=True)

    doc_record: dict[str, Any] = {
        "id": doc_id,
        "uid": uid,
        "original_filename": clean_display_name,
        "stored_filename": stored_name,
        "gcs_object_path": gcs_object_path,
        "mime_type": mime_type,
        "size_bytes": len(raw_bytes),
        "status": "uploaded",
        "detected_doc_type": None,
        "doc_type": None,
        "classification_confidence": None,
        "summary_label": None,
        "user_corrected_type": False,
        "extraction": None,
        "confirmed_extraction": None,
        "confirmed_at": None,
        "error_message": None,
        "failed_stage": None,
        "created_at": now,
        "updated_at": now,
    }
    case_ref.collection("documents").document(doc_id).set(doc_record)
    return doc_record


def get_document_or_404(uid: str, doc_id: str) -> dict[str, Any]:
    db = get_firestore_client()
    snap = db.collection("cases").document(uid).collection("documents").document(doc_id).get()
    if not snap.exists:
        raise HTTPException(status_code=404, detail="Document not found in your case.")
    data = snap.to_dict() or {}
    data["id"] = snap.id
    return data


def get_document_file_path(uid: str, doc_record: dict[str, Any]) -> Path:
    safe = _safe_uid(uid)
    user_dir = get_user_upload_dir(uid)
    stored_name = doc_record.get("stored_filename", "")
    if not stored_name:
        raise HTTPException(status_code=404, detail="Stored file metadata missing.")
    file_path = (user_dir / Path(stored_name).name).resolve()
    if not file_path.is_relative_to(user_dir):
        raise HTTPException(status_code=400, detail="Invalid file path.")

    if not file_path.exists():
        bucket = _get_gcs_bucket()
        gcs_path = doc_record.get("gcs_object_path") or f"cases/{safe}/{Path(stored_name).name}"
        if bucket is not None and gcs_path.startswith(f"cases/{safe}/"):
            blob = bucket.blob(gcs_path)
            if blob.exists():
                blob.download_to_filename(str(file_path))

    if not file_path.exists():
        raise HTTPException(
            status_code=404,
            detail="Uploaded file is missing on server storage. Please delete and re-upload.",
        )
    return file_path


def update_document_fields(uid: str, doc_id: str, updates: dict[str, Any]) -> dict[str, Any]:
    now = _utc_now_iso()
    db = get_firestore_client()
    case_ref = db.collection("cases").document(uid)
    doc_ref = case_ref.collection("documents").document(doc_id)

    payload = {**updates, "updated_at": now}
    doc_ref.update(payload)
    case_ref.set({"uid": uid, "updated_at": now}, merge=True)

    snap = doc_ref.get()
    data = snap.to_dict() or {}
    data["id"] = snap.id
    return data


def compute_workflow_step(documents: list[dict[str, Any]]) -> str:
    if not documents:
        return "upload"

    statuses = [d.get("status") for d in documents]
    if any(s == "classifying" for s in statuses):
        return "classifying"
    if any(s == "extracting" for s in statuses):
        return "extracting"
    if any(s == "error" for s in statuses):
        return "error"
    if any(s in ("uploaded", "classified") for s in statuses):
        return "processing_pending"
    if all(s == "confirmed" for s in statuses):
        return "confirmed"
    if all(s in ("extracted", "confirmed") for s in statuses):
        return "ready_to_confirm"
    return "upload"


def get_case_state(uid: str) -> dict[str, Any]:
    db = get_firestore_client()
    case_ref = db.collection("cases").document(uid)
    case_snap = case_ref.get()
    case_meta = case_snap.to_dict() if case_snap.exists else None

    docs_snaps = case_ref.collection("documents").order_by("created_at").stream()
    documents: list[dict[str, Any]] = []
    for s in docs_snaps:
        item = s.to_dict() or {}
        item["id"] = s.id
        documents.append(item)

    checks_summary = case_meta.get("checks_summary") if case_meta else None
    policy_check = case_meta.get("policy_check") if case_meta else None
    code_issues = len((checks_summary or {}).get("flags", []))
    policy_issues = len((policy_check or {}).get("flags", []))

    return {
        "uid": uid,
        "exists": case_meta is not None or len(documents) > 0,
        "created_at": case_meta.get("created_at") if case_meta else None,
        "updated_at": case_meta.get("updated_at") if case_meta else None,
        "workflow_step": compute_workflow_step(documents),
        "documents": documents,
        "checks_summary": checks_summary,
        "policy_check": policy_check,
        "total_issues_left": code_issues + policy_issues,
        "checks_stale": bool(case_meta.get("checks_stale", False)) if case_meta else False,
    }


def save_case_checks_summary(uid: str, summary_dict: dict[str, Any]) -> None:
    now = _utc_now_iso()
    db = get_firestore_client()
    db.collection("cases").document(uid).set(
        {
            "uid": uid,
            "updated_at": now,
            "checks_summary": summary_dict,
            "checks_stale": False,
        },
        merge=True,
    )


def save_case_policy_check(uid: str, policy_dict: dict[str, Any]) -> None:
    now = _utc_now_iso()
    db = get_firestore_client()
    db.collection("cases").document(uid).set(
        {
            "uid": uid,
            "updated_at": now,
            "policy_check": policy_dict,
        },
        merge=True,
    )


def mark_case_checks_stale(uid: str) -> None:
    db = get_firestore_client()
    case_ref = db.collection("cases").document(uid)
    if case_ref.get().exists:
        case_ref.set({"checks_stale": True, "updated_at": _utc_now_iso()}, merge=True)


def delete_single_document(uid: str, doc_id: str) -> None:
    safe = _safe_uid(uid)
    doc_record = get_document_or_404(uid, doc_id)
    user_dir = get_user_upload_dir(uid)
    stored_name = doc_record.get("stored_filename")
    if stored_name:
        target = (user_dir / Path(stored_name).name).resolve()
        if target.is_relative_to(user_dir) and target.exists():
            target.unlink()

    bucket = _get_gcs_bucket()
    gcs_path = doc_record.get("gcs_object_path")
    if bucket is not None and gcs_path and gcs_path.startswith(f"cases/{safe}/"):
        blob = bucket.blob(gcs_path)
        if blob.exists():
            blob.delete()

    db = get_firestore_client()
    case_ref = db.collection("cases").document(uid)
    case_ref.collection("documents").document(doc_id).delete()
    case_ref.set({"uid": uid, "checks_stale": True, "updated_at": _utc_now_iso()}, merge=True)


def delete_entire_case(uid: str) -> dict[str, int]:
    safe = _safe_uid(uid)
    db = get_firestore_client()
    case_ref = db.collection("cases").document(uid)

    deleted_docs = 0
    for snap in case_ref.collection("documents").stream():
        snap.reference.delete()
        deleted_docs += 1

    if case_ref.get().exists:
        case_ref.delete()

    deleted_files = 0
    bucket = _get_gcs_bucket()
    if bucket is not None:
        for blob in bucket.list_blobs(prefix=f"cases/{safe}/"):
            blob.delete()
            deleted_files += 1

    base = settings.UPLOAD_ROOT.resolve()
    user_dir = (base / safe).resolve()
    if user_dir.is_relative_to(base) and user_dir.exists():
        local_count = sum(1 for p in user_dir.iterdir() if p.is_file())
        if deleted_files == 0:
            deleted_files = local_count
        shutil.rmtree(user_dir, ignore_errors=True)

    return {"deleted_documents": deleted_docs, "deleted_files": deleted_files}
