from __future__ import annotations

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from backend.gemini_service import count_please_check_fields
from backend.main import app
from backend.schemas import (
    ExtractedLineItem,
    ExtractedMedicine,
    GeminiDocumentExtraction,
    TraceableNumberField,
    TraceableStringField,
)
from backend.storage import compute_workflow_step, detect_and_validate_file


def _empty_str() -> TraceableStringField:
    return TraceableStringField(value=None, status="not_present", page=None, raw_line=None)


def _empty_num() -> TraceableNumberField:
    return TraceableNumberField(value=None, status="not_present", page=None, raw_line=None)


def test_file_validation_accepts_pdf_jpeg_png() -> None:
    assert detect_and_validate_file("bill.pdf", b"%PDF-1.7 sample") == ("application/pdf", ".pdf")
    assert detect_and_validate_file("rx.jpg", b"\xff\xd8\xff\xe0jpeg") == ("image/jpeg", ".jpg")
    assert detect_and_validate_file("scan.png", b"\x89PNG\r\n\x1a\npng") == ("image/png", ".png")


def test_file_validation_rejects_invalid_or_spoofed_files() -> None:
    with pytest.raises(HTTPException) as exc1:
        detect_and_validate_file("empty.pdf", b"")
    assert exc1.value.status_code == 400

    with pytest.raises(HTTPException) as exc2:
        detect_and_validate_file("script.exe", b"MZ\x90\x00")
    assert exc2.value.status_code == 400

    with pytest.raises(HTTPException) as exc3:
        detect_and_validate_file("fake.pdf", b"plain text bytes")
    assert exc3.value.status_code == 400


def test_please_check_counts_unreadable_and_missing_expected_fields() -> None:
    ext = GeminiDocumentExtraction(
        patient_name=TraceableStringField(
            value="Aarav Kulkarni", status="read", page=1, raw_line="Patient Name: Aarav Kulkarni"
        ),
        hospital_or_issuer_name=TraceableStringField(
            value="Sahyadri Care Hospital", status="read", page=1, raw_line="SAHYADRI CARE HOSPITAL"
        ),
        admission_date=TraceableStringField(
            value=None, status="unreadable", page=1, raw_line="Admission Date: 2026-11-??"
        ),
        discharge_date=_empty_str(),
        document_date=_empty_str(),
        bill_number=TraceableStringField(
            value="SCH-1", status="read", page=1, raw_line="Bill Number: SCH-1"
        ),
        receipt_number=_empty_str(),
        linked_bill_number=_empty_str(),
        policy_number=_empty_str(),
        subtotal_amount=_empty_num(),
        discount_amount=_empty_num(),
        tax_amount=_empty_num(),
        total_amount=TraceableNumberField(
            value=19550.0, status="read", page=1, raw_line="Total Bill Amount: INR 19550.00"
        ),
        paid_amount=_empty_num(),
        items=[
            ExtractedLineItem(
                description=None,
                category="other",
                quantity=1,
                unit_price=None,
                amount=500.0,
                unreadable=True,
                page=1,
                raw_line="... 500.00",
            )
        ],
        medicines=[
            ExtractedMedicine(
                name="Tab Paracetamol 650mg",
                strength_or_dosage="650mg",
                quantity=15,
                amount=None,
                role="prescribed",
                unreadable=False,
                page=1,
                raw_line="Tab Paracetamol 650mg",
            )
        ],
        quality_warning=None,
    )
    assert count_please_check_fields(ext, "hospital_bill") == 3


def test_workflow_step_transitions() -> None:
    assert compute_workflow_step([]) == "upload"
    assert compute_workflow_step([{"status": "classifying"}]) == "classifying"
    assert compute_workflow_step([{"status": "extracting"}]) == "extracting"
    assert compute_workflow_step([{"status": "error"}]) == "error"
    assert compute_workflow_step([{"status": "extracted"}]) == "ready_to_confirm"


def test_api_requires_bearer_token() -> None:
    client = TestClient(app)
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    unauthed = client.get("/api/case")
    assert unauthed.status_code == 401
