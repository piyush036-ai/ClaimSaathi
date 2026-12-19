from __future__ import annotations

import io
from pathlib import Path

from pypdf import PdfReader

from backend.pdf_summary import (
    compute_case_summary_metrics,
    generate_claim_summary_pdf,
    generate_compiled_claim_packet_pdf,
)
from backend.rules_engine import run_deterministic_checks
from tests.test_rules_engine import _build_clean_claim_docs

FIXTURES_CLEAN = Path(__file__).resolve().parent.parent / "test_fixtures" / "clean_claim"


def test_summary_metrics_and_pdf_for_clean_claim() -> None:
    docs = _build_clean_claim_docs()
    checks = run_deterministic_checks(docs)
    case_state = {
        "uid": "u_test",
        "documents": docs,
        "checks_summary": checks.model_dump(),
        "policy_check": {
            "ran_at": "2026-12-19T00:00:00Z",
            "status": "completed",
            "policy_source_file": "01_policy.pdf",
            "summary_note": "No matching restrictive clause found in the uploaded policy.",
            "flags": [],
            "error_message": None,
        },
    }

    metrics = compute_case_summary_metrics(case_state)
    assert metrics["confirmed_count"] == 7
    assert metrics["hospital_bills_total"] == 15900.0
    assert metrics["pharmacy_bills_total"] == 780.0
    assert metrics["combined_billed_total"] == 16680.0
    assert metrics["confirmed_receipts_total"] == 16680.0
    assert metrics["total_issues_left"] == 0
    assert metrics["clean_status_text"] == "No issues found in our checks"
    assert len(metrics["packet_manifest"]) == 7

    pdf_bytes = generate_claim_summary_pdf(case_state)
    assert pdf_bytes.startswith(b"%PDF-")
    assert len(pdf_bytes) > 1200


def test_compiled_claim_packet_merges_pdfs_and_photos_in_tpa_order() -> None:
    docs = _build_clean_claim_docs()
    file_map = {
        "01_policy.pdf": FIXTURES_CLEAN / "01_policy_schedule.pdf",
        "02_discharge.pdf": FIXTURES_CLEAN / "02_discharge_summary.pdf",
        "03_rx.png": FIXTURES_CLEAN / "03_doctor_prescription.png",
        "04_hbill.pdf": FIXTURES_CLEAN / "04_hospital_final_bill.pdf",
        "05_hreceipt.pdf": FIXTURES_CLEAN / "05_hospital_payment_receipt.pdf",
        "06_pbill.pdf": FIXTURES_CLEAN / "06_pharmacy_bill.pdf",
        "07_preceipt.jpg": FIXTURES_CLEAN / "07_pharmacy_receipt.jpg",
    }
    for d in docs:
        fpath = file_map[d["original_filename"]]
        d["mime_type"] = (
            "application/pdf"
            if fpath.suffix == ".pdf"
            else "image/png"
            if fpath.suffix == ".png"
            else "image/jpeg"
        )

    case_state = {
        "uid": "u_test",
        "documents": docs,
        "checks_summary": {"flags": []},
        "policy_check": {"flags": []},
    }
    confirmed_pairs = [(d, file_map[d["original_filename"]]) for d in docs]
    packet_bytes = generate_compiled_claim_packet_pdf(case_state, confirmed_pairs)
    assert packet_bytes.startswith(b"%PDF-")

    reader = PdfReader(io.BytesIO(packet_bytes))
    assert len(reader.pages) >= 9
    cover_text = reader.pages[0].extract_text()
    assert "REIMBURSEMENT CLAIM SUBMISSION PACKET" in cover_text
    assert "Aarav Kulkarni" in cover_text


def test_summary_metrics_excludes_unconfirmed_documents() -> None:
    docs = _build_clean_claim_docs()
    docs[5]["status"] = "extracted"
    docs[5]["confirmed_extraction"] = None

    case_state = {
        "uid": "u_test",
        "documents": docs,
        "checks_summary": {"flags": []},
        "policy_check": {"flags": []},
    }
    metrics = compute_case_summary_metrics(case_state)
    assert metrics["confirmed_count"] == 6
    assert metrics["pharmacy_bills_total"] == 0.0
