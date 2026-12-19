from __future__ import annotations

from typing import Any

from backend.rules_engine import run_deterministic_checks
from backend.schemas import (
    DocType,
    ExtractedLineItem,
    ExtractedMedicine,
    StoredExtraction,
    TraceableNumberField,
    TraceableStringField,
)


def _s(val: str | None = None, page: int = 1, line: str | None = None, status: str | None = None) -> TraceableStringField:
    eff_status = status or ("read" if val is not None else "not_present")
    return TraceableStringField(
        value=val,
        status=eff_status,  # type: ignore[arg-type]
        page=page if val is not None or eff_status == "unreadable" else None,
        raw_line=line or (f"Line: {val}" if val is not None else None),
    )


def _n(val: float | None = None, page: int = 1, line: str | None = None, status: str | None = None) -> TraceableNumberField:
    eff_status = status or ("read" if val is not None else "not_present")
    return TraceableNumberField(
        value=val,
        status=eff_status,  # type: ignore[arg-type]
        page=page if val is not None or eff_status == "unreadable" else None,
        raw_line=line or (f"Amount: {val}" if val is not None else None),
    )


def _make_doc(
    doc_id: str,
    doc_type: DocType,
    filename: str,
    *,
    confirmed: bool = True,
    patient_name: str | None = "Aarav Kulkarni",
    hospital: str | None = "Sahyadri Care Hospital",
    adm_date: str | None = None,
    dis_date: str | None = None,
    doc_date: str | None = "2026-11-13",
    bill_no: str | None = None,
    receipt_no: str | None = None,
    linked_bill_no: str | None = None,
    policy_no: str | None = None,
    subtotal: float | None = None,
    discount: float | None = None,
    tax: float | None = None,
    total: float | None = None,
    paid: float | None = None,
    items: list[ExtractedLineItem] | None = None,
    medicines: list[ExtractedMedicine] | None = None,
) -> dict[str, Any]:
    ext = StoredExtraction(
        source_file=filename,
        please_check_count=0,
        patient_name=_s(patient_name),
        hospital_or_issuer_name=_s(hospital),
        admission_date=_s(adm_date),
        discharge_date=_s(dis_date),
        document_date=_s(doc_date),
        bill_number=_s(bill_no),
        receipt_number=_s(receipt_no),
        linked_bill_number=_s(linked_bill_no),
        policy_number=_s(policy_no),
        subtotal_amount=_n(subtotal),
        discount_amount=_n(discount),
        tax_amount=_n(tax),
        total_amount=_n(total),
        paid_amount=_n(paid),
        items=items or [],
        medicines=medicines or [],
        quality_warning=None,
    )
    payload = ext.model_dump()
    return {
        "id": doc_id,
        "doc_type": doc_type,
        "original_filename": filename,
        "status": "confirmed" if confirmed else "extracted",
        "extraction": payload,
        "confirmed_extraction": payload if confirmed else None,
    }


def _build_clean_claim_docs() -> list[dict[str, Any]]:
    return [
        _make_doc(
            "d1",
            "policy",
            "01_policy.pdf",
            policy_no="BSH-2026-884120",
        ),
        _make_doc(
            "d2",
            "discharge_summary",
            "02_discharge.pdf",
            adm_date="2026-11-10",
            dis_date="2026-11-13",
            medicines=[
                ExtractedMedicine(
                    name="Tab Paracetamol 650mg",
                    strength_or_dosage="650mg",
                    quantity=15,
                    amount=None,
                    role="prescribed",
                    page=1,
                    raw_line="1. Tab Paracetamol 650mg - Qty: 15",
                )
            ],
        ),
        _make_doc(
            "d3",
            "prescription",
            "03_rx.png",
            patient_name="Mr. Aarav Kulkarni",
            medicines=[
                ExtractedMedicine(
                    name="Inj Ceftriaxone 1g IV",
                    strength_or_dosage="1g",
                    quantity=6,
                    amount=None,
                    role="prescribed",
                    page=1,
                    raw_line="1. Inj Ceftriaxone 1g IV - Qty: 6",
                ),
                ExtractedMedicine(
                    name="Tab Paracetamol 650mg",
                    strength_or_dosage="650mg",
                    quantity=15,
                    amount=None,
                    role="prescribed",
                    page=1,
                    raw_line="2. Tab Paracetamol 650mg - Qty: 15",
                ),
            ],
        ),
        _make_doc(
            "d4",
            "hospital_bill",
            "04_hbill.pdf",
            adm_date="2026-11-10",
            dis_date="2026-11-13",
            bill_no="SCH-INV-2026-4410",
            total=15900.0,
            items=[
                ExtractedLineItem(
                    description="Private Ward Room Rent",
                    category="room_rent",
                    quantity=3,
                    unit_price=4500.0,
                    amount=13500.0,
                    page=1,
                    raw_line="1. Private Ward Room Rent 13500.00",
                ),
                ExtractedLineItem(
                    description="Specialist Consultation",
                    category="consultation",
                    quantity=3,
                    unit_price=800.0,
                    amount=2400.0,
                    page=1,
                    raw_line="2. Specialist Consultation 2400.00",
                ),
            ],
        ),
        _make_doc(
            "d5",
            "receipt",
            "05_hreceipt.pdf",
            receipt_no="SCH-RCPT-9012",
            linked_bill_no="SCH-INV-2026-4410",
            paid=15900.0,
        ),
        _make_doc(
            "d6",
            "pharmacy_bill",
            "06_pbill.pdf",
            bill_no="SMP-PH-7721",
            total=780.0,
            items=[
                ExtractedLineItem(
                    description="Inj Ceftriaxone 1g IV",
                    category="medicine",
                    quantity=6,
                    unit_price=120.0,
                    amount=720.0,
                    page=1,
                    raw_line="1. Inj Ceftriaxone 1g IV 720.00",
                ),
                ExtractedLineItem(
                    description="Tab Paracetamol 650mg",
                    category="medicine",
                    quantity=15,
                    unit_price=4.0,
                    amount=60.0,
                    page=1,
                    raw_line="2. Tab Paracetamol 650mg 60.00",
                ),
            ],
            medicines=[
                ExtractedMedicine(
                    name="Inj Ceftriaxone 1g IV",
                    strength_or_dosage="1g",
                    quantity=6,
                    amount=720.0,
                    role="billed",
                    page=1,
                    raw_line="1. Inj Ceftriaxone 1g IV 720.00",
                ),
                ExtractedMedicine(
                    name="Tab Paracetamol 650mg",
                    strength_or_dosage="650mg",
                    quantity=15,
                    amount=60.0,
                    role="billed",
                    page=1,
                    raw_line="2. Tab Paracetamol 650mg 60.00",
                ),
            ],
        ),
        _make_doc(
            "d7",
            "receipt",
            "07_preceipt.jpg",
            receipt_no="SMP-RCPT-3309",
            linked_bill_no="SMP-PH-7721",
            paid=780.0,
        ),
    ]


def test_clean_claim_produces_zero_flags_and_exact_clean_message() -> None:
    summary = run_deterministic_checks(_build_clean_claim_docs())
    assert summary.issues_left == 0
    assert summary.flags == []
    assert summary.status_message == "No issues found in our checks"


def test_unconfirmed_documents_are_never_used_in_checks() -> None:
    docs = _build_clean_claim_docs()
    for d in docs:
        d["status"] = "extracted"
        d["confirmed_extraction"] = None

    summary = run_deterministic_checks(docs)
    assert summary.confirmed_document_count == 0
    assert summary.unconfirmed_document_count == 7
    assert summary.flags == []


def test_missing_required_documents_and_hospital_receipt() -> None:
    docs = [
        _make_doc(
            "h1",
            "hospital_bill",
            "bill.pdf",
            adm_date="2026-10-05",
            dis_date="2026-10-08",
            bill_no="HB-100",
            total=5000.0,
            items=[
                ExtractedLineItem(
                    description="Room Rent",
                    category="room_rent",
                    quantity=1,
                    unit_price=5000.0,
                    amount=5000.0,
                    page=1,
                    raw_line="Room Rent 5000.00",
                )
            ],
        )
    ]
    summary = run_deterministic_checks(docs)
    ids = {f.id for f in summary.flags}
    assert "missing_doc_policy" in ids
    assert "missing_doc_discharge_summary" in ids
    assert "missing_hosp_receipt_hb_100" in ids


def test_name_and_date_mismatches_caught_with_traceability() -> None:
    docs = _build_clean_claim_docs()
    docs[3]["confirmed_extraction"]["patient_name"]["value"] = "Meena Sharma"
    docs[3]["confirmed_extraction"]["patient_name"]["raw_line"] = "Patient Name: Meena Sharma"
    docs[3]["confirmed_extraction"]["discharge_date"]["value"] = "2026-11-18"
    docs[3]["confirmed_extraction"]["discharge_date"]["raw_line"] = "Discharge Date: 2026-11-18"

    summary = run_deterministic_checks(docs)
    by_type = {f.check_type: f for f in summary.flags}
    assert "name_mismatch" in by_type
    assert by_type["name_mismatch"].source_file == "04_hbill.pdf"
    assert by_type["name_mismatch"].comparison_source_file == "02_discharge.pdf"

    assert "date_mismatch" in by_type
    assert "2026-11-18" in by_type["date_mismatch"].extracted_line


def test_unprescribed_and_fuzzy_near_match_medicines() -> None:
    docs = _build_clean_claim_docs()
    docs[5]["confirmed_extraction"]["medicines"].extend(
        [
            ExtractedMedicine(
                name="Tab Paracetmol 650mg",
                strength_or_dosage="650mg",
                quantity=10,
                amount=40.0,
                role="billed",
                page=1,
                raw_line="3. Tab Paracetmol 650mg 40.00",
            ).model_dump(),
            ExtractedMedicine(
                name="Tab Paracetamol 500mg",
                strength_or_dosage="500mg",
                quantity=10,
                amount=30.0,
                role="billed",
                page=1,
                raw_line="4. Tab Paracetamol 500mg 30.00",
            ).model_dump(),
            ExtractedMedicine(
                name="Cap Rosuvastatin 20mg",
                strength_or_dosage="20mg",
                quantity=30,
                amount=690.0,
                role="billed",
                page=1,
                raw_line="5. Cap Rosuvastatin 20mg 690.00",
            ).model_dump(),
        ]
    )
    docs[5]["confirmed_extraction"]["total_amount"]["value"] = 780.0
    docs[6]["confirmed_extraction"]["paid_amount"]["value"] = 780.0

    summary = run_deterministic_checks(docs)
    fuzzy_flags = [f for f in summary.flags if f.check_type == "fuzzy_medicine_match"]
    unprescribed_flags = [f for f in summary.flags if f.check_type == "unprescribed_medicine"]

    assert len(fuzzy_flags) == 2
    assert all(f.severity == "please_check" for f in fuzzy_flags)

    assert len(unprescribed_flags) == 1
    assert "Rosuvastatin" in unprescribed_flags[0].title
    assert unprescribed_flags[0].severity == "action_required"


def test_pharmacy_bill_without_receipt_flagged() -> None:
    docs = [d for d in _build_clean_claim_docs() if d["original_filename"] != "07_preceipt.jpg"]
    summary = run_deterministic_checks(docs)
    pharm_flags = [f for f in summary.flags if f.check_type == "pharmacy_bill_no_receipt"]
    assert len(pharm_flags) == 1
    assert pharm_flags[0].missing_doc_type == "receipt"


def test_possible_double_billing_and_item_sum_mismatch() -> None:
    docs = _build_clean_claim_docs()
    xray = ExtractedLineItem(
        description="Chest X-Ray PA View",
        category="diagnostics",
        quantity=1,
        unit_price=1200.0,
        amount=1200.0,
        item_date="2026-11-11",
        page=1,
        raw_line="Chest X-Ray PA View (2026-11-11) 1200.00",
    ).model_dump()
    docs[3]["confirmed_extraction"]["items"].extend([xray, xray])
    docs[3]["confirmed_extraction"]["total_amount"]["value"] = 21300.0
    docs[4]["confirmed_extraction"]["paid_amount"]["value"] = 21300.0

    summary = run_deterministic_checks(docs)
    check_types = {f.check_type for f in summary.flags}
    assert "possible_double_billing" in check_types
    assert "item_sum_mismatch" in check_types


def test_discount_and_tax_reconciliation_does_not_false_alarm() -> None:
    docs = _build_clean_claim_docs()
    docs[3]["confirmed_extraction"]["discount_amount"]["value"] = 900.0
    docs[3]["confirmed_extraction"]["tax_amount"]["value"] = 750.0
    docs[3]["confirmed_extraction"]["total_amount"]["value"] = 15750.0
    docs[4]["confirmed_extraction"]["paid_amount"]["value"] = 15750.0

    summary = run_deterministic_checks(docs)
    assert summary.issues_left == 0
